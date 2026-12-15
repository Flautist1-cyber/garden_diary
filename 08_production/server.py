#!/usr/bin/env python3
"""
«Электронный дневник садовода» — PRODUCTION backend (§4.2).
Только stdlib: http.server + sqlite3. Ни одной pip-зависимости.

Надстройка над MVP (07_backend):
  • Auth:      register / login / refresh (ротация) / logout, TTL у токенов
  • Media:     base64-upload с magic-byte sniffing → sha-имена на диске
  • Devices:   push-регистрация (FCM/APNs), upsert по (user, token)
  • Notifs:    push-outbox (create / list?unread / mark read)
  • Health:    метрики (счётчики, версия, uptime)

Запуск:   python3 server.py [--fresh] [--noseed] [--port 8770] [--db ...] [--media ...]
Схема:    schema_production.sql (12 таблиц)
Тесты:    python3 test_prod.py   (поднимает сервер сам на случайном порту)
"""
import argparse, base64, hashlib, hmac, json, os, re, secrets, sqlite3, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

BASE = os.path.dirname(os.path.abspath(__file__))
MON = ['Январь','Февраль','Март','Апрель','Май','Июнь',
       'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']
VERSION = '1.0.0'
ACCESS_TTL_H = 24          # часы жизни access-токена
REFRESH_TTL_D = 30         # дни жизни refresh-токена
MAX_MEDIA_BYTES = 4 * 1024 * 1024
START = time.time()
PUBLIC_ROUTES = {'health', 'login', 'register', 'refresh', 'seed', 'feedback'}

# ------------------------------------------------------------------ helpers
def sha256(s: str) -> str:
    return hashlib.sha256(s.encode('utf-8')).hexdigest()

def make_token() -> str:
    return secrets.token_hex(16)

def iso_utc(ts: float) -> str:
    return time.strftime('%Y-%m-%dT%H:%M:%S', time.gmtime(ts))

def rows(cur):  return [dict(r) for r in cur.fetchall()]

def api_error(status, code, msg):
    return status, {'error': code, 'message': msg}

def sniff(raw: bytes):
    """Magic bytes → (ext, mime) или (None, None)."""
    if raw[:3] == b'\xff\xd8\xff':                    return 'jpg', 'image/jpeg'
    if raw[:8] == b'\x89PNG\r\n\x1a\n':               return 'png', 'image/png'
    if raw[:4] == b'GIF8' and raw[:6] in (b'GIF87a', b'GIF89a'):
        return 'gif', 'image/gif'
    if raw[:4] == b'RIFF' and raw[8:12] == b'WEBP':   return 'webp', 'image/webp'
    return None, None

class FileBody:
    """Бинарный ответ (media serve) —区别于 JSON-payload."""
    def __init__(self, mime, data):
        self.mime = mime
        self.data = data

# ------------------------------------------------------------------ server
class App:
    def __init__(self, db_path, media_dir):
        self.db_path = db_path
        self.media_dir = media_dir

    def db(self):
        con = sqlite3.connect(self.db_path)
        con.row_factory = sqlite3.Row
        con.execute("PRAGMA foreign_keys = ON")
        return con

    def init(self):
        with open(os.path.join(BASE, 'schema_production.sql'), encoding='utf-8') as f:
            schema = f.read()
        os.makedirs(self.media_dir, exist_ok=True)
        con = self.db()
        con.executescript(schema)
        con.commit()
        con.close()

    # ------------------------------------------------------------- auth ---
    def auth(self, con, headers):
        m = re.match(r'^Bearer (\S+)$', headers.get('Authorization', ''))
        if not m:
            return None
        row = con.execute("SELECT user_id, expires_at FROM access_tokens WHERE token=?",
                          (m.group(1),)).fetchone()
        if not row or row['expires_at'] <= iso_utc(time.time()):
            return None
        return row['user_id']

    def issue_pair(self, con, user_id, device=''):
        """Новая пара токенов: access (24ч) + refresh (30д)."""
        now = time.time()
        acc, ref = make_token(), secrets.token_hex(16)
        con.execute("INSERT INTO access_tokens(token,user_id,device,expires_at) VALUES(?,?,?,?)",
                    (acc, user_id, device, iso_utc(now + ACCESS_TTL_H * 3600)))
        con.execute("INSERT INTO refresh_tokens(user_id,token,device,expires_at) VALUES(?,?,?,?)",
                    (user_id, ref, device, iso_utc(now + REFRESH_TTL_D * 86400)))
        return acc, ref

    def user_payload(self, u):
        return {'id': u['id'], 'name': u['name'], 'username': u['username'],
                'region': u['region'], 'climate_zone': u['climate_zone']}

    def login(self, body):
        username = (body.get('username') or '').strip()
        password = body.get('password') or ''
        with self.db() as con:
            u = con.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
            if not u or not hmac.compare_digest(u['password_hash'], sha256(username + ':' + password)):
                return api_error(401, 'bad_credentials', 'Неверный логин или пароль')
            acc, ref = self.issue_pair(con, u['id'], body.get('device', ''))
            return 200, {'token': acc, 'refresh_token': ref, 'user': self.user_payload(u)}

    def register(self, body):
        username = (body.get('username') or '').strip().lower()
        password = body.get('password') or ''
        name = (body.get('name') or '').strip() or username
        if len(username) < 3:
            return api_error(400, 'bad_request', 'username: минимум 3 символа')
        if len(password) < 6:
            return api_error(400, 'bad_request', 'password: минимум 6 символов')
        with self.db() as con:
            if con.execute("SELECT id FROM users WHERE username=?", (username,)).fetchone():
                return api_error(409, 'username_taken', 'Логин уже занят')
            cur = con.execute("INSERT INTO users(name,username,password_hash) VALUES(?,?,?)",
                              (name, username, sha256(username + ':' + password)))
            uid = cur.lastrowid
            acc, ref = self.issue_pair(con, uid, body.get('device', ''))
            u = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
            return 201, {'token': acc, 'refresh_token': ref, 'user': self.user_payload(u)}

    def refresh(self, body):
        """Ротация: старый refresh гасится, выдаётся новая пара."""
        rt = body.get('refresh_token') or ''
        with self.db() as con:
            row = con.execute("SELECT * FROM refresh_tokens WHERE token=?", (rt,)).fetchone()
            if not row or row['revoked_at'] or row['expires_at'] <= iso_utc(time.time()):
                return api_error(401, 'bad_refresh_token', 'Refresh-токен недействителен')
            con.execute("UPDATE refresh_tokens SET revoked_at=? WHERE id=?",
                        (iso_utc(time.time()), row['id']))
            acc, ref = self.issue_pair(con, row['user_id'], row['device'] or '')
            return 200, {'token': acc, 'refresh_token': ref}

    def logout(self, con, uid, headers):
        m = re.match(r'^Bearer (\S+)$', headers.get('Authorization', ''))
        if m:
            con.execute("DELETE FROM access_tokens WHERE token=? AND user_id=?", (m.group(1), uid))
        return 200, {'ok': True}

    def require_plot(self, con, user_id, plot_id):
        p = con.execute("SELECT * FROM plots WHERE id=? AND user_id=?", (plot_id, user_id)).fetchone()
        return dict(p) if p else None

    # ------------------------------------------------------------ plots ---
    def list_plots(self, con, user_id):
        ps = rows(con.execute("SELECT * FROM plots WHERE user_id=? ORDER BY id", (user_id,)))
        for p in ps:
            p['objects'] = rows(con.execute("SELECT * FROM plot_objects WHERE plot_id=? ORDER BY id", (p['id'],)))
        return 200, {'plots': ps}

    def create_plot(self, con, user_id, body):
        if not body.get('name'):
            return api_error(400, 'bad_request', 'name обязателен')
        cur = con.execute("""INSERT INTO plots(user_id,name,address,area_m2,zone_type,privacy,note)
                             VALUES(?,?,?,?,?,?,?)""",
                          (user_id, body['name'], body.get('address'), body.get('area_m2'),
                           body.get('zone_type', 'open_ground'), body.get('privacy', 'private'), body.get('note')))
        for o in body.get('objects', []):
            con.execute("INSERT INTO plot_objects(plot_id,kind,name,area_m2,sun,soil,note) VALUES(?,?,?,?,?,?,?)",
                        (cur.lastrowid, o.get('kind', 'bed'), o.get('name', 'Грядка'),
                         o.get('area_m2'), o.get('sun'), o.get('soil'), o.get('note')))
        p = self.require_plot(con, user_id, cur.lastrowid)
        p['objects'] = rows(con.execute("SELECT * FROM plot_objects WHERE plot_id=? ORDER BY id", (p['id'],)))
        return 201, {'plot': p}

    def patch_plot(self, con, user_id, plot_id, body):
        p = self.require_plot(con, user_id, plot_id)
        if not p:
            return api_error(404, 'not_found', 'Участок не найден')
        fields = {k: v for k, v in body.items() if k in ('name', 'address', 'area_m2', 'zone_type', 'privacy', 'note')}
        if fields:
            sets = ','.join(f"{k}=?" for k in fields)
            con.execute(f"UPDATE plots SET {sets} WHERE id=?", [*fields.values(), plot_id])
        p = self.require_plot(con, user_id, plot_id)
        p['objects'] = rows(con.execute("SELECT * FROM plot_objects WHERE plot_id=? ORDER BY id", (plot_id,)))
        return 200, {'plot': p}

    def delete_plot(self, con, user_id, plot_id):
        cur = con.execute("DELETE FROM plots WHERE id=? AND user_id=?", (plot_id, user_id))
        if not cur.rowcount:
            return api_error(404, 'not_found', 'Участок не найден')
        return 200, {'ok': True}

    # ------------------------------------------------------------ tasks ---
    def list_tasks(self, con, user_id, plot_id, qs):
        sql, args = "SELECT * FROM tasks WHERE plot_id=?", [plot_id]
        if qs.get('status'):
            sql += " AND status=?"; args.append(qs['status'][0])
        if qs.get('due'):
            sql += " AND due_at LIKE ?"; args.append(qs['due'][0] + '%')
        sql += " ORDER BY due_at IS NULL, due_at, id"
        return 200, {'tasks': rows(con.execute(sql, args))}

    def create_task(self, con, user_id, plot_id, body):
        if not body.get('title'):
            return api_error(400, 'bad_request', 'title обязателен')
        if not self.require_plot(con, user_id, plot_id):
            return api_error(404, 'not_found', 'Участок не найден')
        cur = con.execute("""INSERT INTO tasks(plot_id,title,note,status,source,due_at,location)
                             VALUES(?,?,?,?,?,?,?)""",
                          (plot_id, body['title'], body.get('note'), body.get('status', 'new'),
                           body.get('source', 'manual'), body.get('due_at'), body.get('location')))
        t = con.execute("SELECT * FROM tasks WHERE id=?", (cur.lastrowid,)).fetchone()
        return 201, {'task': dict(t)}

    def patch_task(self, con, user_id, plot_id, task_id, body):
        t = con.execute("SELECT t.* FROM tasks t JOIN plots p ON p.id=t.plot_id WHERE t.id=? AND p.user_id=?",
                        (task_id, user_id)).fetchone()
        if not t:
            return api_error(404, 'not_found', 'Задача не найдена')
        fields = {k: v for k, v in body.items() if k in ('title', 'note', 'status', 'due_at', 'location')}
        if 'status' in body and body['status'] == 'done' and not t['done_at']:
            fields['done_at'] = iso_utc(time.time())
        if 'status' in body and body['status'] != 'done':
            fields['done_at'] = None
        if fields:
            fields['updated_at'] = iso_utc(time.time())
            sets = ','.join(f"{k}=?" for k in fields)
            con.execute(f"UPDATE tasks SET {sets} WHERE id=?", [*fields.values(), task_id])
        t = con.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
        return 200, {'task': dict(t)}

    def delete_task(self, con, user_id, plot_id, task_id):
        cur = con.execute("DELETE FROM tasks WHERE id=? AND plot_id=? AND plot_id IN (SELECT id FROM plots WHERE user_id=?)",
                          (task_id, plot_id, user_id))
        if not cur.rowcount:
            return api_error(404, 'not_found', 'Задача не найдена')
        return 200, {'ok': True}

    # ---------------------------------------------------------- journal ---
    def list_journal(self, con, user_id, plot_id, qs):
        sql, args = "SELECT * FROM journal_entries WHERE plot_id=?", [plot_id]
        if qs.get('tag'):
            sql += " AND tags LIKE ?"; args.append(f'%"{qs["tag"][0]}"%')
        sql += " ORDER BY entry_date DESC, id DESC"
        return 200, {'entries': rows(con.execute(sql, args))}

    def create_entry(self, con, user_id, plot_id, body):
        if not body.get('entry_date'):
            return api_error(400, 'bad_request', 'entry_date обязателен (YYYY-MM-DD)')
        if not self.require_plot(con, user_id, plot_id):
            return api_error(404, 'not_found', 'Участок не найден')
        cur = con.execute("""INSERT INTO journal_entries(plot_id,title,body,entry_date,tags,photos)
                             VALUES(?,?,?,?,?,?)""",
                          (plot_id, body.get('title'), body.get('body', ''), body['entry_date'],
                           json.dumps(body.get('tags', []), ensure_ascii=False),
                           json.dumps(body.get('photos', []), ensure_ascii=False)))
        e = con.execute("SELECT * FROM journal_entries WHERE id=?", (cur.lastrowid,)).fetchone()
        return 201, {'entry': dict(e)}

    def patch_entry(self, con, user_id, plot_id, entry_id, body):
        e = con.execute("SELECT je.* FROM journal_entries je JOIN plots p ON p.id=je.plot_id WHERE je.id=? AND p.user_id=?",
                        (entry_id, user_id)).fetchone()
        if not e:
            return api_error(404, 'not_found', 'Запись не найдена')
        fields = {k: v for k, v in body.items() if k in ('title', 'body', 'entry_date')}
        if 'tags' in body:
            fields['tags'] = json.dumps(body['tags'], ensure_ascii=False)
        if 'photos' in body:
            fields['photos'] = json.dumps(body['photos'], ensure_ascii=False)
        if fields:
            fields['updated_at'] = iso_utc(time.time())
            sets = ','.join(f"{k}=?" for k in fields)
            con.execute(f"UPDATE journal_entries SET {sets} WHERE id=?", [*fields.values(), entry_id])
        e = con.execute("SELECT * FROM journal_entries WHERE id=?", (entry_id,)).fetchone()
        return 200, {'entry': dict(e)}

    def delete_entry(self, con, user_id, plot_id, entry_id):
        cur = con.execute("""DELETE FROM journal_entries WHERE id=? AND plot_id=?
                             AND plot_id IN (SELECT id FROM plots WHERE user_id=?)""",
                          (entry_id, plot_id, user_id))
        if not cur.rowcount:
            return api_error(404, 'not_found', 'Запись не найдена')
        return 200, {'ok': True}

    # --------------------------------------------------------- rotation ---
    def rotation(self, con, user_id, plot_id):
        objs = rows(con.execute("""SELECT o.*, (
                SELECT GROUP_CONCAT(DISTINCT p.crop) FROM plantings p WHERE p.object_id=o.id
              ) AS crops FROM plot_objects o WHERE o.plot_id=? ORDER BY o.id""", (plot_id,)))
        plans = rows(con.execute("""SELECT bp.*, o.name AS object_name FROM bed_plans bp
                LEFT JOIN plot_objects o ON o.id=bp.object_id WHERE bp.plot_id=? ORDER BY bp.season""", (plot_id,)))
        seasons = sorted({pl['season'] for pl in plans})
        return 200, {'objects': objs, 'plans': plans, 'seasons': seasons}

    # ------------------------------------------------------------ media ---
    def media_upload(self, con, user_id, body):
        data_b64 = body.get('data')
        if not isinstance(data_b64, str) or not data_b64:
            return api_error(400, 'bad_request', 'data (base64) обязателен')
        try:
            raw = base64.b64decode(data_b64)
        except Exception:
            return api_error(400, 'bad_request', 'data: не base64')
        if not raw:
            return api_error(400, 'bad_request', 'пустой файл')
        if len(raw) > MAX_MEDIA_BYTES:
            return api_error(413, 'too_large', f'максимум {MAX_MEDIA_BYTES // (1024*1024)} МБ')
        ext, mime = sniff(raw)
        if not ext:
            return api_error(400, 'unsupported_media', 'нужен JPEG / PNG / WebP / GIF')
        plot_id = body.get('plot_id')
        if plot_id and not self.require_plot(con, user_id, int(plot_id)):
            return api_error(404, 'not_found', 'Участок не найден')
        sha = hashlib.sha256(raw).hexdigest()[:16]
        fname = sha + '.' + ext
        path = os.path.join(self.media_dir, fname)
        if not os.path.exists(path):                      # дедуп по sha
            with open(path, 'wb') as f:
                f.write(raw)
        cur = con.execute("""INSERT INTO media(user_id,plot_id,object_id,filename,sha,ext,mime,size_bytes,caption)
                             VALUES(?,?,?,?,?,?,?,?,?)""",
                          (user_id, plot_id, body.get('object_id'), body.get('filename') or fname,
                           sha, ext, mime, len(raw), body.get('caption')))
        m = dict(con.execute("SELECT * FROM media WHERE id=?", (cur.lastrowid,)).fetchone())
        m['url'] = f"/api/media/{m['id']}"
        return 201, {'media': m}

    def media_serve(self, con, user_id, media_id):
        m = con.execute("SELECT * FROM media WHERE id=? AND user_id=?", (media_id, user_id)).fetchone()
        if not m:
            return api_error(404, 'not_found', 'Медиа не найдена')
        path = os.path.join(self.media_dir, m['sha'] + '.' + m['ext'])
        if not os.path.exists(path):
            return api_error(404, 'not_found', 'Файл потерян на диске')
        with open(path, 'rb') as f:
            data = f.read()
        return 200, FileBody(m['mime'], data)

    def media_delete(self, con, user_id, media_id):
        cur = con.execute("DELETE FROM media WHERE id=? AND user_id=?", (media_id, user_id))
        if not cur.rowcount:
            return api_error(404, 'not_found', 'Медиа не найдена')
        return 200, {'ok': True}

    # ---------------------------------------------------------- devices ---
    def devices_register(self, con, user_id, body):
        plat = (body.get('platform') or '').lower()
        if plat not in ('ios', 'android', 'web'):
            return api_error(400, 'bad_request', 'platform: ios|android|web')
        tok = body.get('push_token')
        if not tok:
            return api_error(400, 'bad_request', 'push_token обязателен')
        con.execute("""INSERT INTO devices(user_id,platform,push_token,app_version) VALUES(?,?,?,?)
                       ON CONFLICT(user_id,push_token)
                       DO UPDATE SET app_version=excluded.app_version, last_seen=datetime('now')""",
                    (user_id, plat, tok, body.get('app_version')))
        d = dict(con.execute("SELECT * FROM devices WHERE user_id=? AND push_token=?", (user_id, tok)).fetchone())
        return 200, {'device': d}

    def devices_list(self, con, user_id):
        return 200, {'devices': rows(con.execute(
            "SELECT * FROM devices WHERE user_id=? ORDER BY id", (user_id,)))}

    def devices_delete(self, con, user_id, dev_id):
        cur = con.execute("DELETE FROM devices WHERE id=? AND user_id=?", (dev_id, user_id))
        if not cur.rowcount:
            return api_error(404, 'not_found', 'Устройство не найдено')
        return 200, {'ok': True}

    # ----------------------------------------------------- notifications ---
    def notif_create(self, con, user_id, body):
        if not body.get('title'):
            return api_error(400, 'bad_request', 'title обязателен')
        kind = body.get('kind') or 'general'
        payload = body.get('payload') or {}
        cur = con.execute("INSERT INTO notifications(user_id,kind,title,body,payload) VALUES(?,?,?,?,?)",
                          (user_id, kind, body['title'], body.get('body', ''),
                           json.dumps(payload, ensure_ascii=False)))
        n = dict(con.execute("SELECT * FROM notifications WHERE id=?", (cur.lastrowid,)).fetchone())
        n['payload'] = json.loads(n['payload'])
        return 201, {'notification': n}

    def notif_list(self, con, user_id, qs):
        sql, args = "SELECT * FROM notifications WHERE user_id=?", [user_id]
        if qs.get('unread'):
            sql += " AND read_at IS NULL"
        sql += " ORDER BY id DESC"
        ns = rows(con.execute(sql, args))
        for n in ns:
            n['payload'] = json.loads(n['payload'])
        unread = con.execute("SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read_at IS NULL",
                             (user_id,)).fetchone()['c']
        return 200, {'notifications': ns, 'unread': unread}

    def notif_mark_read(self, con, user_id, notif_id, body):
        n = con.execute("SELECT * FROM notifications WHERE id=? AND user_id=?", (notif_id, user_id)).fetchone()
        if not n:
            return api_error(404, 'not_found', 'Уведомление не найдено')
        read = body.get('read', True)
        con.execute("UPDATE notifications SET read_at=? WHERE id=?",
                    (iso_utc(time.time()) if read else None, notif_id))
        n = dict(con.execute("SELECT * FROM notifications WHERE id=?", (notif_id,)).fetchone())
        n['payload'] = json.loads(n['payload'])
        return 200, {'notification': n}

    # --------------------------------------------------- export / import ---
    def export_payload(self, con, user_id):
        plots = rows(con.execute("SELECT * FROM plots WHERE user_id=? ORDER BY id", (user_id,)))
        tasks, entries, plantings, bedplans, objects = [], [], [], [], []
        for p in plots:
            tasks   += rows(con.execute("SELECT * FROM tasks WHERE plot_id=?", (p['id'],)))
            entries += rows(con.execute("SELECT * FROM journal_entries WHERE plot_id=?", (p['id'],)))
            plantings += rows(con.execute("SELECT * FROM plantings WHERE plot_id=?", (p['id'],)))
            bedplans  += rows(con.execute("SELECT * FROM bed_plans WHERE plot_id=?", (p['id'],)))
            objects   += rows(con.execute("SELECT * FROM plot_objects WHERE plot_id=?", (p['id'],)))
        for e in entries:
            e['tags'] = json.loads(e['tags']); e['photos'] = json.loads(e['photos'])
        media = rows(con.execute("SELECT * FROM media WHERE user_id=? ORDER BY id", (user_id,)))
        devices = rows(con.execute("SELECT * FROM devices WHERE user_id=? ORDER BY id", (user_id,)))
        u = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        return {'v': 1, 'exported_at': iso_utc(time.time()), 'version': VERSION,
                'user': {'name': u['name'], 'region': u['region'], 'climate_zone': u['climate_zone']},
                'plots': plots, 'objects': objects, 'tasks': tasks,
                'entries': entries, 'plantings': plantings, 'bed_plans': bedplans,
                'media': media, 'devices': devices}

    def sync_export(self, con, user_id):
        return 200, self.export_payload(con, user_id)

    def sync_import(self, con, user_id, body):
        """JSON прототипа (⬇️ Экспорт) или полный export_payload."""
        data = body.get('data', body)
        if not isinstance(data, dict):
            return api_error(400, 'bad_request', 'нужен JSON-объект')
        plot_id = None
        if data.get('plots'):
            plot = data['plots'][0] if isinstance(data['plots'][0], dict) else {'name': str(data['plots'][0])}
            row = con.execute("SELECT id FROM plots WHERE user_id=? AND name=?",
                              (user_id, plot.get('name', 'Участок'))).fetchone()
            if row:
                plot_id = row['id']
            else:
                cur = con.execute("INSERT INTO plots(user_id,name,zone_type,note) VALUES(?,?,?,?)",
                                  (user_id, plot.get('name', 'Участок'),
                                   plot.get('zone_type', 'open_ground'), json.dumps(plot, ensure_ascii=False)[:200]))
                plot_id = cur.lastrowid
        n_tasks = 0
        for t in data.get('tasks', []):
            if not isinstance(t, dict):
                continue
            due = t.get('due_at')
            if not due and t.get('year') and t.get('month') is not None and t.get('day'):
                due = f"{t['year']}-{int(t['month'])+1:02d}-{int(t['day']):02d}"
            con.execute("""INSERT INTO tasks(plot_id,title,note,status,source,due_at,location)
                           VALUES(?,?,?,?,?,?,?)""",
                        (plot_id, t.get('title', 'Задача'), t.get('sub'),
                         'done' if t.get('done') else t.get('status', 'new'),
                         'manual', due, t.get('where')))
            n_tasks += 1
        n_entries = 0
        for e in data.get('entries', []):
            if not isinstance(e, dict):
                continue
            date = e.get('entry_date')
            if not date and e.get('when'):
                m = re.match(r'(\d{1,2})\s+(\S+)', e['when'])
                if m:
                    mi = next((i for i, x in enumerate(MON) if x.lower().startswith(m.group(2).lower()[:3])), 5)
                    date = f"2026-{mi+1:02d}-{int(m.group(1)):02d}"
            date = date or iso_utc(time.time())[:10]
            photos = e.get('photos', [])
            photos = [p if isinstance(p, dict) else {'emoji': p[0], 'cls': p[1]} for p in photos]
            con.execute("""INSERT INTO journal_entries(plot_id,body,entry_date,tags,photos)
                           VALUES(?,?,?,?,?)""",
                        (plot_id, e.get('text', ''), date,
                         json.dumps(e.get('tags', []), ensure_ascii=False),
                         json.dumps(photos, ensure_ascii=False)))
            n_entries += 1
        return 200, {'ok': True, 'plot_id': plot_id, 'tasks_imported': n_tasks, 'entries_imported': n_entries}

    # -------------------------------------------------------------- seed ---
    def seed(self, con=None):
        own = con is None
        con = con or self.db()
        try:
            if con.execute("SELECT COUNT(*) c FROM users WHERE username='mariya'").fetchone()['c']:
                return False
            con.execute("INSERT INTO users(name,username,password_hash,region,climate_zone) VALUES(?,?,?,?,?)",
                        ('Мария Садоводова', 'mariya', sha256('mariya:garden2026'), 'Дача «Липки», Ленобласть', 'зона 4'))
            uid = con.execute("SELECT id FROM users WHERE username='mariya'").fetchone()['id']
            con.execute("INSERT INTO plots(user_id,name,address,area_m2,zone_type,note) VALUES(?,?,?,?,?,?)",
                        (uid, 'Дача «Липки»', 'Ленобласть, Всеволожский р-н', 6.0, 'open_ground', 'Плёночный парник у плетня'))
            pid = con.execute("SELECT id FROM plots WHERE user_id=?", (uid,)).fetchone()['id']
            objs = [('bed', 'Грядка № 1', 1.0, 'full_sun', 'суглинок'),
                    ('bed', 'Грядка № 2', 1.0, 'full_sun', 'суглинок'),
                    ('bed', 'Грядка № 3', 4.0, 'full_sun', 'суглинок'),
                    ('bed', 'Грядка № 4', 1.0, 'partial_shade', 'суглинок'),
                    ('greenhouse', 'Теплица', 6.0, 'full_sun', None),
                    ('tree', 'Малина', None, 'full_sun', None),
                    ('compost', 'Компостер', None, None, None)]
            for k, n, a, s, soil in objs:
                con.execute("INSERT INTO plot_objects(plot_id,kind,name,area_m2,sun,soil) VALUES(?,?,?,?,?,?)",
                            (pid, k, n, a, s, soil))
            tasks = [
                ('Пролить томаты под плёночным парником', 'done', '2026-06-13T07:40', 'Парник'),
                ('Прорыхлить почву после полива', 'new', '2026-06-13T12:00', 'Грядка № 2'),
                ('Подкормить огурцы настоем', 'new', '2026-06-13T18:00', 'Теплица'),
                ('Обрезать малину после плодоношения', 'new', '2026-06-14T10:00', 'Малина'),
                ('Записать сорт и дату высадки перцев', 'new', '2026-06-15T10:00', 'Теплица'),
                ('Прикрыть рассаду от заморозков', 'done', '2026-06-12T20:00', 'Парник'),
                ('Поливать томаты дважды в неделю', 'in_progress', '2026-06-16T18:00', 'Грядка № 3'),
            ]
            for title, st, due, loc in tasks:
                done_at = due if st == 'done' else None
                con.execute("""INSERT INTO tasks(plot_id,title,status,due_at,location,done_at)
                               VALUES(?,?,?,?,?,?)""", (pid, title, st, due, loc, done_at))
            entries = [
                ('2026-06-13', 'Первые томаты в парнике', 'Заметила первую кисть у сорта «Дубрава». Парник на ночь, днём проветриваю.', ['tomato', 'photo'], []),
                ('2026-06-11', 'Полив и рыхление', 'Пролила грядки после жары, прорыхлила crustку. Малина подвязана.', ['water'], []),
                ('2026-06-09', 'Высадка перцев', 'Высадила 4 сорта перцев в теплицу: кустовой, слитный, рогатый, паприка.', ['photo'], []),
                ('2026-06-07', 'Заморозки', 'Прогноз до −2 °C — накрыла всё спанбондом, включая грядки у плетня.', ['weather'], []),
            ]
            for date, title, body, tags, photos in entries:
                con.execute("""INSERT INTO journal_entries(plot_id,title,body,entry_date,tags,photos)
                               VALUES(?,?,?,?,?,?)""",
                            (pid, title, body, date, json.dumps(tags), json.dumps(photos)))
            plantings = [('Грядка № 3', 'Томаты', 'Дубрава', 'active'), ('Грядка № 3', 'Огурцы', 'Мунго', 'active'),
                         ('Теплица', 'Перцы', '4 сорта', 'active'), ('Малина', 'Малина', 'Помолотская', 'harvested')]
            for obj, crop, variety, st in plantings:
                oid = con.execute("SELECT id FROM plot_objects WHERE plot_id=? AND name=?", (pid, obj)).fetchone()['id']
                con.execute("INSERT INTO plantings(plot_id,object_id,crop,variety,season,status) VALUES(?,?,?,?,?,?)",
                            (pid, oid, crop, variety, '2026', st))
            beds = [('Грядка № 1', 'Томаты', 'solanaceae'), ('Грядка № 1', 'Капуста', 'brassicaceae'),
                    ('Грядка № 2', 'Огурцы', 'cucurbitaceae'), ('Грядка № 2', 'Морковь', 'apiaceae'),
                    ('Грядка № 3', 'Перцы', 'solanaceae'), ('Грядка № 3', 'Земляника', 'rosaceae'),
                    ('Грядка № 4', 'Салат', 'asteraceae')]
            for obj, crop, fam in beds:
                oid = con.execute("SELECT id FROM plot_objects WHERE plot_id=? AND name=?", (pid, obj)).fetchone()['id']
                con.execute("INSERT INTO bed_plans(plot_id,season,object_id,crop,family) VALUES(?,?,?,?,?)",
                            (pid, '2027', oid, crop, fam))
            con.commit()
            return True
        finally:
            if own:
                con.close()

# ------------------------------------------------------------------ router
ROUTES = []
def route(method, pattern):
    rx = re.compile('^' + pattern + '$')
    def reg(name):
        ROUTES.append((method, rx, name, pattern))
        return name
    return reg

class Handler(BaseHTTPRequestHandler):
    app: App = None

    def _send(self, status, payload):
        if isinstance(payload, FileBody):
            body = payload.data
            ctype = payload.mime
        else:
            body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
            ctype = 'application/json; charset=utf-8'
        self.send_response(status)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if not n:
            return {}
        raw = self.rfile.read(n)
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return {'_raw': raw.decode('utf-8', 'replace')}

    def _dispatch(self, http_method):
        u = urlparse(self.path)
        path = u.path.rstrip('/') or '/'
        qs = parse_qs(u.query)
        for m, rx, name, pattern in ROUTES:
            if m != http_method:
                continue
            mo = rx.match(path)
            if not mo:
                continue
            groups = mo.groups()
            body = self._body() if http_method in ('POST', 'PATCH') else {}   # drain до auth (иначе Broken pipe у клиента на больших телах)
            with self.app.db() as con:
                uid = self.app.auth(con, self.headers)
                if name not in PUBLIC_ROUTES:
                    if uid is None:
                        return self._send(401, {'error': 'no_token', 'message': 'Нужен Bearer-токен'})
                try:
                    fn = getattr(self, 'h_' + name)
                    status, payload = fn(con, uid, groups, qs, body)
                    if status < 300 and http_method in ('POST', 'PATCH', 'DELETE'):
                        con.commit()
                except Exception as e:  # noqa: BLE001
                    status, payload = 500, {'error': 'server', 'message': str(e)}
            return self._send(status, payload)
        self._send(404, {'error': 'not_found', 'message': f'Нет маршрута {http_method} {path}'})

    # ---------------------------------------------------------- handlers --
    def h_health(self, con, uid, g, qs, body):
        def c(table):
            return con.execute(f"SELECT COUNT(*) c FROM {table}").fetchone()['c']
        return 200, {'ok': True, 'version': VERSION,
                     'uptime_s': round(time.time() - START, 1),
                     'time': iso_utc(time.time()),
                     'plots': c('plots'), 'users': c('users'), 'tasks': c('tasks'),
                     'entries': c('journal_entries'), 'media': c('media'),
                     'devices': c('devices'), 'notifications': c('notifications')}

    def h_feedback(self, con, uid, g, qs, body):
        """POST /api/feedback — приём обратной связи от тестеров.
        Работает и с авторизацией и без (PUBLIC_ROUTE).
        """
        rating = body.get('rating', 0)
        comment = str(body.get('comment', ''))[:2000]
        user_name = str(body.get('user', ''))[:200]
        platform = str(body.get('platform', ''))[:20]
        vk_user_id = body.get('vk_user_id')
        if vk_user_id is not None:
            vk_user_id = str(vk_user_id)[:40]
        if not isinstance(rating, int) or rating < 1 or rating > 5:
            return 400, api_error(400, 'bad_rating', 'rating: 1–5')
        con.execute(
            'INSERT INTO feedback (user_id, rating, comment, user_name, platform, vk_user_id) '
            'VALUES (?,?,?,?,?,?)',
            (uid, rating, comment, user_name, platform, vk_user_id))
        fid = con.execute('SELECT last_insert_rowid()').fetchone()[0]
        return 201, {'ok': True, 'id': fid}

    def h_feedback_list(self, con, uid, g, qs, body):
        """GET /api/feedback — список отзывов (для разработчика)."""
        limit = min(int(qs.get('limit', ['50'])[0]), 200)
        offset = int(qs.get('offset', ['0'])[0])
        rows_ = rows(con.execute(
            'SELECT * FROM feedback ORDER BY created_at DESC LIMIT ? OFFSET ?',
            (limit, offset)))
        total = con.execute('SELECT COUNT(*) FROM feedback').fetchone()[0]
        return 200, {'ok': True, 'total': total, 'items': rows_}

    def h_register(self, con, uid, g, qs, body):
        return self.app.register(body)

    def h_login(self, con, uid, g, qs, body):
        return self.app.login(body)

    def h_refresh(self, con, uid, g, qs, body):
        return self.app.refresh(body)

    def h_logout(self, con, uid, g, qs, body):
        return self.app.logout(con, uid, self.headers)

    def h_seed(self, con, uid, g, qs, body):
        created = self.app.seed(con)
        return 200, {'seeded': created}

    def h_plots_list(self, con, uid, g, qs, body):
        return self.app.list_plots(con, uid)

    def h_plots_create(self, con, uid, g, qs, body):
        return self.app.create_plot(con, uid, body)

    def h_plots_one(self, con, uid, g, qs, body):
        plot_id = int(g[0])
        p = self.app.require_plot(con, uid, plot_id)
        if not p:
            return api_error(404, 'not_found', 'Участок не найден')
        if self.command == 'PATCH':
            return self.app.patch_plot(con, uid, plot_id, body)
        p['objects'] = [dict(o) for o in con.execute("SELECT * FROM plot_objects WHERE plot_id=?", (plot_id,))]
        return 200, {'plot': p}

    def h_plots_delete(self, con, uid, g, qs, body):
        return self.app.delete_plot(con, uid, int(g[0]))

    def h_tasks_list(self, con, uid, g, qs, body):
        if not self.app.require_plot(con, uid, int(g[0])):
            return api_error(404, 'not_found', 'Участок не найден')
        return self.app.list_tasks(con, uid, int(g[0]), qs)

    def h_tasks_create(self, con, uid, g, qs, body):
        return self.app.create_task(con, uid, int(g[0]), body)

    def h_tasks_one(self, con, uid, g, qs, body):
        if self.command == 'DELETE':
            return self.app.delete_task(con, uid, int(g[0]), int(g[1]))
        return self.app.patch_task(con, uid, int(g[0]), int(g[1]), body)

    def h_journal_list(self, con, uid, g, qs, body):
        if not self.app.require_plot(con, uid, int(g[0])):
            return api_error(404, 'not_found', 'Участок не найден')
        return self.app.list_journal(con, uid, int(g[0]), qs)

    def h_journal_create(self, con, uid, g, qs, body):
        return self.app.create_entry(con, uid, int(g[0]), body)

    def h_journal_one(self, con, uid, g, qs, body):
        return self.app.patch_entry(con, uid, int(g[0]), int(g[1]), body)

    def h_journal_delete(self, con, uid, g, qs, body):
        return self.app.delete_entry(con, uid, int(g[0]), int(g[1]))

    def h_rotation(self, con, uid, g, qs, body):
        if not self.app.require_plot(con, uid, int(g[0])):
            return api_error(404, 'not_found', 'Участок не найден')
        return self.app.rotation(con, uid, int(g[0]))

    def h_media_upload(self, con, uid, g, qs, body):
        return self.app.media_upload(con, uid, body)

    def h_media_serve(self, con, uid, g, qs, body):
        return self.app.media_serve(con, uid, int(g[0]))

    def h_media_delete(self, con, uid, g, qs, body):
        return self.app.media_delete(con, uid, int(g[0]))

    def h_devices_register(self, con, uid, g, qs, body):
        return self.app.devices_register(con, uid, body)

    def h_devices_list(self, con, uid, g, qs, body):
        return self.app.devices_list(con, uid)

    def h_devices_delete(self, con, uid, g, qs, body):
        return self.app.devices_delete(con, uid, int(g[0]))

    def h_notif_create(self, con, uid, g, qs, body):
        return self.app.notif_create(con, uid, body)

    def h_notif_list(self, con, uid, g, qs, body):
        return self.app.notif_list(con, uid, qs)

    def h_notif_one(self, con, uid, g, qs, body):
        return self.app.notif_mark_read(con, uid, int(g[0]), body)

    def h_export(self, con, uid, g, qs, body):
        return self.app.sync_export(con, uid)

    def h_import(self, con, uid, g, qs, body):
        payload = body.get('data', body) if isinstance(body, dict) else body
        return self.app.sync_import(con, uid, {'data': payload})

    def do_OPTIONS(self):
        self._send(204, {})

    def do_GET(self):
        self._dispatch('GET')

    def do_POST(self):
        self._dispatch('POST')

    def do_PATCH(self):
        self._dispatch('PATCH')

    def do_DELETE(self):
        self._dispatch('DELETE')

    def log_message(self, fmt, *args):
        if os.environ.get('GD_QUIET'):
            return
        sys.stderr.write(f"[{time.strftime('%H:%M:%S')}] {self.address_string()} {fmt%args}\n")

for _m, _p, _n in [
    ('GET',    '/api/health',                      'health'),
    ('POST',   '/api/auth/register',               'register'),
    ('POST',   '/api/auth/login',                  'login'),
    ('POST',   '/api/auth/refresh',                'refresh'),
    ('POST',   '/api/auth/logout',                 'logout'),
    ('POST',   '/api/seed',                        'seed'),
    ('GET',    '/api/plots',                       'plots_list'),
    ('POST',   '/api/plots',                       'plots_create'),
    ('GET',    r'/api/plots/(\d+)',                'plots_one'),
    ('PATCH',  r'/api/plots/(\d+)',                'plots_one'),
    ('DELETE', r'/api/plots/(\d+)',                'plots_delete'),
    ('GET',    r'/api/plots/(\d+)/tasks',          'tasks_list'),
    ('POST',   r'/api/plots/(\d+)/tasks',          'tasks_create'),
    ('PATCH',  r'/api/plots/(\d+)/tasks/(\d+)',    'tasks_one'),
    ('DELETE', r'/api/plots/(\d+)/tasks/(\d+)',    'tasks_one'),
    ('GET',    r'/api/plots/(\d+)/journal',        'journal_list'),
    ('POST',   r'/api/plots/(\d+)/journal',        'journal_create'),
    ('PATCH',  r'/api/plots/(\d+)/journal/(\d+)',  'journal_one'),
    ('DELETE', r'/api/plots/(\d+)/journal/(\d+)',  'journal_delete'),
    ('GET',    r'/api/plots/(\d+)/rotation',       'rotation'),
    ('POST',   '/api/media',                       'media_upload'),
    ('GET',    r'/api/media/(\d+)',                'media_serve'),
    ('DELETE', r'/api/media/(\d+)',                'media_delete'),
    ('POST',   '/api/devices',                     'devices_register'),
    ('GET',    '/api/devices',                     'devices_list'),
    ('DELETE', r'/api/devices/(\d+)',              'devices_delete'),
    ('POST',   '/api/notifications',               'notif_create'),
    ('GET',    '/api/notifications',               'notif_list'),
    ('PATCH',  r'/api/notifications/(\d+)',        'notif_one'),
    ('GET',    '/api/sync/export',                 'export'),
    ('POST',   '/api/sync/import',                 'import'),
    ('POST',   '/api/feedback',                    'feedback'),
    ('GET',    '/api/feedback',                    'feedback_list'),
]:
    route(_m, _p)(_n)

def con_has_users(path):
    if not os.path.exists(path):
        return False
    try:
        con = sqlite3.connect(path)
        n = con.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        con.close()
        return n > 0
    except sqlite3.Error:
        return False

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8770)
    ap.add_argument('--db', default=os.path.join(BASE, 'garden_prod.db'))
    ap.add_argument('--media', default=os.path.join(BASE, 'media_prod'))
    ap.add_argument('--fresh', action='store_true', help='пересоздать БД и media, засидить')
    ap.add_argument('--noseed', action='store_true', help='не сидеть автоматически')
    a = ap.parse_args()
    app = App(a.db, a.media)
    if a.fresh:
        for p in (a.db,):
            if os.path.exists(p):
                os.remove(p)
        if os.path.isdir(a.media):
            for f in os.listdir(a.media):
                os.remove(os.path.join(a.media, f))
            os.rmdir(a.media)
    app.init()
    if not a.noseed and (a.fresh or not con_has_users(a.db)):
        if app.seed():
            print('seeded: mariya / garden2026')
    Handler.app = app
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), Handler)
    print(f'gd-prod v{VERSION} на http://127.0.0.1:{a.port}  (db: {a.db}, media: {a.media})')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass

if __name__ == '__main__':
    main()
