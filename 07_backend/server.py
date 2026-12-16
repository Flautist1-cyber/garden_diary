#!/usr/bin/env python3
"""
«Электронный дневник садовода» — backend MVP.
Только stdlib: http.server + sqlite3. Ни одной pip-зависимости.

Запуск:   python3 server.py [--port 8765] [--db garden.db]
Документ: API.md
Тесты:    python3 test_api.py   (поднимает сервер сам на随机 порту)
"""
import argparse, hashlib, hmac, json, os, re, sqlite3, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

BASE = os.path.dirname(os.path.abspath(__file__))
MON = ['Январь','Февраль','Март','Апрель','Май','Июнь',
       'Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']

# ------------------------------------------------------------------ helpers
def sha256(s: str) -> str:
    return hashlib.sha256(s.encode('utf-8')).hexdigest()

def make_token(user_id: int) -> str:
    return hashlib.sha256(f"{user_id}:{time.time_ns()}".encode()).hexdigest()[:32]

def rows(cur):  return [dict(r) for r in cur.fetchall()]

def api_error(status, code, msg):
    return status, {'error': code, 'message': msg}

def vk_sign_ok(params: dict, secret: str) -> bool:
    """Проверка подписи параметров запуска VK (п. 1.2.2 Правил).
    sign = HMAC-SHA256(secret, «k=v&k=v…» по алфавиту, без самого sign), hex."""
    got = str(params.get('sign') or '').strip().lower()
    if not got or not secret:
        return False
    base = '&'.join(f'{k}={params[k]}' for k in sorted(params) if k != 'sign')
    calc = hmac.new(secret.encode('utf-8'), base.encode('utf-8'), hashlib.sha256).hexdigest()
    return hmac.compare_digest(calc, got)

# ------------------------------------------------------------------ server
class App:
    def __init__(self, db_path):
        self.db_path = db_path

    def db(self):
        con = sqlite3.connect(self.db_path)
        con.row_factory = sqlite3.Row
        con.execute("PRAGMA foreign_keys = ON")
        return con

    def init(self):
        with open(os.path.join(BASE, 'schema_sqlite.sql'), encoding='utf-8') as f:
            schema = f.read()
        con = self.db()
        con.executescript(schema)
        con.commit()
        con.close()

    # ------------------------------------------------------------- auth ---
    def login(self, body):
        username = (body.get('username') or '').strip()
        password = body.get('password') or ''
        with self.db() as con:
            u = con.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
            if not u or not hmac.compare_digest(u['password_hash'], sha256(username + ':' + password)):
                return api_error(401, 'bad_credentials', 'Неверный логин или пароль')
            tok = make_token(u['id'])
            con.execute("""INSERT INTO sync_tokens(user_id, token, device, updated_at)
                           VALUES(?,?,?,datetime('now'))
                           ON CONFLICT(user_id) DO UPDATE SET token=excluded.token,
                             device=excluded.device, updated_at=excluded.updated_at""",
                        (u['id'], tok, body.get('device', '')))
            return 200, {'token': tok, 'user': {'id': u['id'], 'name': u['name'],
                     'username': u['username'], 'region': u['region'], 'climate_zone': u['climate_zone']}}

    # --------------------------------------------------------- VK sign ---
    def vk_verify(self, body):
        """POST /api/vk/verify: проверяет подпись параметров запуска VK.
        Секрет (VK_APP_SECRET) живёт только на сервере; VK_APP_ID — необязательный
        второй барьер, чтобы чужие launch-параметры не прошли на нашем хосте."""
        secret = (os.environ.get('VK_APP_SECRET') or '').strip()
        if not secret:
            return api_error(503, 'vk_secret_missing', 'VK_APP_SECRET не задан на сервере')
        if not isinstance(body, dict) or not body.get('sign'):
            return api_error(400, 'sign_missing', 'Нет параметра sign')
        if not vk_sign_ok(body, secret):
            return api_error(401, 'bad_sign', 'Подпись параметров запуска неверна')
        want_app = (os.environ.get('VK_APP_ID') or '').strip()
        got_app = str(body.get('vk_app_id') or '')
        if want_app and got_app != want_app:
            return api_error(401, 'wrong_app', 'vk_app_id не совпадает с приложением')
        uid = str(body.get('vk_user_id') or '')
        return 200, {'ok': True,
                     'vk_user_id': int(uid) if uid.isdigit() else None,
                     'vk_app_id': got_app,
                     'vk_ts': str(body.get('vk_ts') or '')}

    def auth(self, con, headers):
        h = headers.get('Authorization', '')
        m = re.match(r'^Bearer (\S+)$', h)
        if not m:
            return None
        row = con.execute("SELECT user_id FROM sync_tokens WHERE token=?", (m.group(1),)).fetchone()
        return row['user_id'] if row else None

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
            fields['done_at'] = time.strftime('%Y-%m-%dT%H:%M')
        if 'status' in body and body['status'] != 'done':
            fields['done_at'] = None
        if fields:
            fields['updated_at'] = time.strftime('%Y-%m-%dT%H:%M:%S')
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
        u = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        return {'v': 1, 'exported_at': time.strftime('%Y-%m-%dT%H:%M:%S'),
                'user': {'name': u['name'], 'region': u['region'], 'climate_zone': u['climate_zone']},
                'plots': plots, 'objects': objects, 'tasks': tasks,
                'entries': entries, 'plantings': plantings, 'bed_plans': bedplans}

    def sync_export(self, con, user_id):
        return 200, self.export_payload(con, user_id)

    def sync_import(self, con, user_id, body):
        """Принимает JSON прототипа (вкладку ⬇️ Экспорт) или полный export_payload."""
        data = body.get('data', body)
        if not isinstance(data, dict):
            return api_error(400, 'bad_request', 'нужен JSON-объект')
        plot_id = None
        if data.get('plots'):
            plot = data['plots'][0] if isinstance(data['plots'][0], dict) else {'name': str(data['plots'][0])}
            cur = con.execute("SELECT id FROM plots WHERE user_id=? AND name=?", (user_id, plot.get('name', 'Участок')))
            row = cur.fetchone()
            if row:
                plot_id = row['id']
            else:
                cur = con.execute("INSERT INTO plots(user_id,name,zone_type,note) VALUES(?,?,?,?)",
                                  (user_id, plot.get('name', 'Участок'),
                                   plot.get('zone_type', 'open_ground'), json.dumps(plot, ensure_ascii=False)[:200]))
                plot_id = cur.lastrowid
        # --- задачи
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
        # --- записи дневника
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
            date = date or time.strftime('%Y-%m-%d')
            photos = e.get('photos', [])
            photos = [p if isinstance(p, dict) else {'emoji': p[0], 'cls': p[1]} for p in photos]
            con.execute("""INSERT INTO journal_entries(plot_id,body,entry_date,tags,photos)
                           VALUES(?,?,?,?,?)""",
                        (plot_id, e.get('text', ''), date,
                         json.dumps(e.get('tags', []), ensure_ascii=False),
                         json.dumps(photos, ensure_ascii=False)))
            n_entries += 1
        s = data.get('s', {})
        if isinstance(s, dict) and s.get('streak'):
            con.execute("UPDATE users SET region=? WHERE id=? AND region IS NULL",
                        (s.get('region') or None, user_id))
        return 200, {'ok': True, 'plot_id': plot_id, 'tasks_imported': n_tasks, 'entries_imported': n_entries}

    # -------------------------------------------------------------- seed ---
    def seed(self, con=None):
        own = con is None
        con = con or self.db()
        try:
            if con.execute("SELECT COUNT(*) c FROM users").fetchone()['c']:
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
                ('2026-06-11', 'Полив и рыхление', 'Пролила грядки после жары, prорыхлила crustку. Малина đáp tramp.', ['water'], []),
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
ROUTES = []  # (method, regex, handler_name)
def route(method, pattern):
    rx = re.compile('^' + pattern + '$')
    def reg(name):
        ROUTES.append((method, rx, name, pattern))
        return name
    return reg

class Handler(BaseHTTPRequestHandler):
    app: App = None

    def _send(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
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
            with self.app.db() as con:
                uid = self.app.auth(con, self.headers)
                if name not in ('health', 'login', 'seed', 'vk_verify'):
                    if uid is None:
                        return self._send(401, {'error': 'no_token', 'message': 'Нужен Bearer-токен'})
                try:
                    fn = getattr(self, 'h_' + name)
                    status, payload = fn(con, uid, groups, qs, self._body())
                    if status < 300 and http_method in ('POST', 'PATCH', 'DELETE'):
                        con.commit()
                except Exception as e:  # noqa: BLE001
                    status, payload = 500, {'error': 'server', 'message': str(e)}
            return self._send(status, payload)
        self._send(404, {'error': 'not_found', 'message': f'Нет маршрута {method} {path}'})

    # handlers: (con, uid, groups, qs, body) -> (status, payload)
    def h_health(self, con, uid, g, qs, body):
        n = con.execute("SELECT COUNT(*) c FROM plots").fetchone()['c']
        return 200, {'ok': True, 'plots': n, 'time': time.strftime('%Y-%m-%dT%H:%M:%S')}

    def h_login(self, con, uid, g, qs, body):
        return self.app.login(body)

    def h_seed(self, con, uid, g, qs, body):
        created = self.app.seed(con)
        return 200, {'seeded': created}

    def h_vk_verify(self, con, uid, g, qs, body):
        return self.app.vk_verify(body)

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
        p = dict(p)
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

    def h_journal_delete(self, con, uid, g, qs, body):
        return self.app.delete_entry(con, uid, int(g[0]), int(g[1]))

    def h_rotation(self, con, uid, g, qs, body):
        if not self.app.require_plot(con, uid, int(g[0])):
            return api_error(404, 'not_found', 'Участок не найден')
        return self.app.rotation(con, uid, int(g[0]))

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

# маршруты объявлены после Handler
for _m, _p, _n in [
    ('GET',    '/api/health',                      'health'),
    ('POST',   '/api/auth/login',                  'login'),
    ('POST',   '/api/seed',                        'seed'),
    ('POST',   '/api/vk/verify',                   'vk_verify'),
    ('GET',    '/api/plots',                       'plots_list'),
    ('POST',   '/api/plots',                       'plots_create'),
    ('GET',    r'/api/plots/(\d+)',               'plots_one'),
    ('PATCH',  r'/api/plots/(\d+)',               'plots_one'),
    ('DELETE', r'/api/plots/(\d+)',               'plots_delete'),
    ('GET',    r'/api/plots/(\d+)/tasks',         'tasks_list'),
    ('POST',   r'/api/plots/(\d+)/tasks',         'tasks_create'),
    ('PATCH',  r'/api/plots/(\d+)/tasks/(\d+)',  'tasks_one'),
    ('DELETE', r'/api/plots/(\d+)/tasks/(\d+)',  'tasks_one'),
    ('GET',    r'/api/plots/(\d+)/journal',       'journal_list'),
    ('POST',   r'/api/plots/(\d+)/journal',       'journal_create'),
    ('DELETE', r'/api/plots/(\d+)/journal/(\d+)', 'journal_delete'),
    ('GET',    r'/api/plots/(\d+)/rotation',      'rotation'),
    ('GET',    '/api/sync/export',                 'export'),
    ('POST',   '/api/sync/import',                 'import'),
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
    ap.add_argument('--port', type=int, default=8765)
    ap.add_argument('--db', default=os.path.join(BASE, 'garden.db'))
    ap.add_argument('--fresh', action='store_true', help='пересоздать БД и засидить')
    ap.add_argument('--noseed', action='store_true', help='не сидить автоматически')
    a = ap.parse_args()
    app = App(a.db)
    if a.fresh and os.path.exists(a.db):
        os.remove(a.db)
    app.init()
    if not a.noseed and (a.fresh or not con_has_users(a.db)):
        if app.seed():
            print('seeded: mariya / garden2026')
    Handler.app = app
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), Handler)
    print(f'gd-backend на http://127.0.0.1:{a.port}  (db: {a.db})')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass

if __name__ == '__main__':
    main()
