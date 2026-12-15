#!/usr/bin/env python3
"""
Production API-тесты (§4.2): 51 проверок, сервер поднимается сам.
  1 auth/health 11 | 2 plots 6 | 3 tasks 7 | 4 journal 6 | 5 rotation 1
  6 media 8 | 7 devices 4 | 8 notifications 5 | 9 sync 3
Запуск: python3 test_prod.py
"""
import base64, json, os, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error

BASE = os.path.dirname(os.path.abspath(__file__))
PORT = None
ROOT = ''
DB = os.path.join(tempfile.gettempdir(), f'gd_test_prod_{os.getpid()}.db')
MEDIA = os.path.join(tempfile.gettempdir(), f'gd_test_media_{os.getpid()}')
TOKEN = None
LAST_CODE = LAST_DATA = LAST_CTYPE = None
PASS = FAIL = 0
RESULTS = []
MAX_MEDIA = 4 * 1024 * 1024

# минимальные валидные «заголовки» форматов для magic-byte sniffing
PNG  = b'\x89PNG\r\n\x1a\n' + b'\x00\x00\x00\rIHDR' + bytes(range(200))
JPG  = b'\xff\xd8\xff\xe0' + b'\x00\x10JFIF\x00' + bytes(range(150))
WEBP = b'RIFF' + (100).to_bytes(4, 'little') + b'WEBPVP8 ' + bytes(range(120))

def req(method, path, body=None, token='cur', expect=None, raw=False):
    tok = TOKEN if token == 'cur' else token
    headers = {'Content-Type': 'application/json'}
    if tok:
        headers['Authorization'] = 'Bearer ' + tok
    r = urllib.request.Request(ROOT + path, method=method,
        data=json.dumps(body).encode() if body is not None else None, headers=headers)
    try:
        with urllib.request.urlopen(r, timeout=20) as resp:
            code, resp_data, ct = resp.status, resp.read(), resp.headers.get('Content-Type')
    except urllib.error.HTTPError as e:
        code, resp_data, ct = e.code, e.read(), e.headers.get('Content-Type')
    global LAST_CODE, LAST_DATA, LAST_CTYPE
    data = resp_data if raw else json.loads(resp_data or b'{}')
    if expect is not None and code != expect:
        RESULTS.append(('❌', f'{method} {path} → ожидался {expect}',
                        f'получен {code}: {str(data)[:140]}'))
    LAST_CODE, LAST_DATA, LAST_CTYPE = code, data, ct
    return code, data

def t(name, fn):
    global PASS, FAIL
    try:
        r = fn()
        if r is True or r is None or (isinstance(r, dict) and r.get('ok')):
            PASS += 1; RESULTS.append(('✅', name, ''))
        else:
            FAIL += 1; RESULTS.append(('❌', name, json.dumps(r, ensure_ascii=False)[:200]))
    except Exception as e:
        import traceback
        FAIL += 1; RESULTS.append(('❌', name, 'THROW: ' + str(e) + '\n' + traceback.format_exc()[-400:]))

def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p

def run_tests():
    global TOKEN
    RT, NEW, MID, DID, NID, PLOT2 = {}, {}, {}, {}, {}, {}

    # ============================== 1. auth / health (11) ==================
    def h11():
        c, d = req('GET', '/api/health')
        return {'ok': c == 200 and d['ok'] is True and d['version'] == '1.0.0'
                and d['plots'] == 0 and d['users'] == 0 and 'uptime_s' in d}
    def h12():
        c, d = req('POST', '/api/auth/register', {'username': 'petr', 'password': 'secret123', 'name': 'Пётр'})
        NEW['a'], NEW['r'] = d.get('token'), d.get('refresh_token')
        return {'ok': c == 201 and bool(NEW['a']) and bool(NEW['r'])
                and d['user']['username'] == 'petr' and d['user']['name'] == 'Пётр'}
    def h13():
        c, d = req('POST', '/api/auth/register', {'username': 'petr', 'password': 'secret123'})
        return {'ok': c == 409 and d.get('error') == 'username_taken'}
    def h14():
        c, d = req('POST', '/api/auth/register', {'username': 'ab', 'password': 'x'})
        return {'ok': c == 400 and d.get('error') == 'bad_request'}
    def h15():
        c, d = req('POST', '/api/seed')
        return {'ok': c == 200 and d.get('seeded') is True}
    def h16():
        global TOKEN
        c, d = req('POST', '/api/auth/login', {'username': 'mariya', 'password': 'garden2026'})
        TOKEN, RT['v'] = d.get('token'), d.get('refresh_token')
        return {'ok': c == 200 and bool(TOKEN) and bool(RT['v'])
                and d['user']['name'] == 'Мария Садоводова'}
    def h17():
        c, d = req('POST', '/api/auth/login', {'username': 'mariya', 'password': 'nope'})
        return {'ok': c == 401 and d.get('error') == 'bad_credentials'}
    def h18():
        global TOKEN
        bak, TOKEN = TOKEN, None
        c, d = req('GET', '/api/plots')
        TOKEN = bak
        return {'ok': c == 401 and d.get('error') == 'no_token'}
    def h19():
        global TOKEN
        c, d = req('POST', '/api/auth/refresh', {'refresh_token': RT['v']})
        TOKEN = d.get('token')
        c2, d2 = req('POST', '/api/auth/refresh', {'refresh_token': RT['v']})   # старый → погашен
        return {'ok': c == 200 and bool(TOKEN) and bool(d.get('refresh_token'))
                and c2 == 401 and d2.get('error') == 'bad_refresh_token'}
    def h110():
        c, d = req('POST', '/api/auth/refresh', {'refresh_token': 'garbage123'})
        return {'ok': c == 401 and d.get('error') == 'bad_refresh_token'}
    def h111():
        global TOKEN
        c, _ = req('POST', '/api/auth/logout')
        c2, d2 = req('GET', '/api/plots')
        c3, d3 = req('POST', '/api/auth/login', {'username': 'mariya', 'password': 'garden2026'})
        TOKEN = d3['token']
        return {'ok': c == 200 and c2 == 401 and d2.get('error') == 'no_token' and c3 == 200}
    t('1.1 health: version + метрики + пустые', h11)
    t('1.2 register → 201, пара токенов', h12)
    t('1.3 register дубль → 409', h13)
    t('1.4 register username<3 → 400', h14)
    t('1.5 seed → seeded=True', h15)
    t('1.6 login mariya → access+refresh', h16)
    t('1.7 login неверный → 401', h17)
    t('1.8 plots без токена → 401', h18)
    t('1.9 refresh: ротация, старый погашен', h19)
    t('1.10 refresh мусор → 401', h110)
    t('1.11 logout: access умирает', h111)

    # ============================== 2. plots (6) ===========================
    def h21():
        c, d = req('GET', '/api/plots')
        p = d['plots'][0]
        return {'ok': len(d['plots']) == 1 and len(p['objects']) == 7 and p['name'] == 'Дача «Липки»'}
    def h22():
        c, d = req('GET', '/api/plots/1')
        return {'ok': len(d['plot']['objects']) == 7 and d['plot']['zone_type'] == 'open_ground'}
    def h23():
        c, _ = req('GET', '/api/plots/99', expect=404)
        return {'ok': c == 404}
    def h24():
        c, d = req('POST', '/api/plots', {'name': 'Новый сад',
            'objects': [{'name': 'Грядка № 1'}, {'name': 'Грядка № 2', 'kind': 'bed'}]})
        return {'ok': c == 201 and d['plot']['name'] == 'Новый сад' and len(d['plot']['objects']) == 2}
    def h25():
        c, d = req('PATCH', '/api/plots/2', {'name': 'Сад за домом'})
        return {'ok': c == 200 and d['plot']['name'] == 'Сад за домом'}
    def h26():
        c1, _ = req('DELETE', '/api/plots/2')
        c2, _ = req('GET', '/api/plots/2', expect=404)
        return {'ok': c1 == 200 and c2 == 404}
    t('2.1 plots: 1 участок, 7 объектов', h21)
    t('2.2 plot one: объекты вложены', h22)
    t('2.3 plot one 404', h23)
    t('2.4 plot create + objects', h24)
    t('2.5 plot patch', h25)
    t('2.6 plot delete → 404', h26)

    # ============================== 3. tasks (7) ===========================
    def h31():
        _, d = req('GET', '/api/plots/1/tasks')
        return {'ok': len(d['tasks']) == 7 and sum(1 for x in d['tasks'] if x['status'] == 'done') == 2}
    def h32():
        _, d = req('GET', '/api/plots/1/tasks?status=done')
        return {'ok': len(d['tasks']) == 2 and all(x['status'] == 'done' for x in d['tasks'])}
    def h33():
        _, d = req('GET', '/api/plots/1/tasks?due=2026-06-13')
        return {'ok': len(d['tasks']) == 3}
    def h34():
        c, d = req('POST', '/api/plots/1/tasks', {'title': 'Полить малину', 'due_at': '2026-06-20T09:00', 'location': 'Малина'})
        return {'ok': c == 201 and d['task']['title'] == 'Полить малину' and d['task']['status'] == 'new'}
    def h35():
        c, d = req('POST', '/api/plots/1/tasks', {'note': 'без тайтла'})
        return {'ok': c == 400 and d.get('error') == 'bad_request'}
    def h36():
        _, d = req('GET', '/api/plots/1/tasks?status=new')
        task = next(x for x in d['tasks'] if x['title'] == 'Полить малину')
        _, d2 = req('PATCH', f"/api/plots/1/tasks/{task['id']}", {'status': 'done'})
        return {'ok': d2['task']['status'] == 'done' and d2['task']['done_at'] is not None}
    def h37():
        _, d = req('GET', '/api/plots/1/tasks?status=done')
        task = next(x for x in d['tasks'] if x['title'] == 'Полить малину')
        c1, _ = req('DELETE', f"/api/plots/1/tasks/{task['id']}")
        c2, _ = req('DELETE', f"/api/plots/1/tasks/{task['id']}", expect=404)
        return {'ok': c1 == 200 and c2 == 404}
    t('3.1 tasks: 7 шт, 2 done', h31)
    t('3.2 tasks filter status=done', h32)
    t('3.3 tasks filter due=2026-06-13 → 3', h33)
    t('3.4 tasks create', h34)
    t('3.5 tasks create без title → 400', h35)
    t('3.6 tasks patch done → done_at', h36)
    t('3.7 tasks delete → 404', h37)

    # ============================== 4. journal (6) =========================
    def h41():
        _, d = req('GET', '/api/plots/1/journal')
        return {'ok': len(d['entries']) == 4}
    def h42():
        _, d = req('GET', '/api/plots/1/journal?tag=photo')
        return {'ok': len(d['entries']) == 2}
    def h43():
        c, d = req('POST', '/api/plots/1/journal', {'title': 'Тест записи', 'body': 'Проверка', 'entry_date': '2026-06-14', 'tags': ['test']})
        return {'ok': c == 201 and d['entry']['title'] == 'Тест записи' and json.loads(d['entry']['tags']) == ['test']}
    def h44():
        c, d = req('POST', '/api/plots/1/journal', {'title': 'Без даты'})
        return {'ok': c == 400 and d.get('error') == 'bad_request'}
    def h45():
        _, d = req('GET', '/api/plots/1/journal')
        e = next(x for x in d['entries'] if x['title'] == 'Тест записи')
        _, d2 = req('PATCH', f"/api/plots/1/journal/{e['id']}", {'body': 'Обновлено'})
        return {'ok': d2['entry']['body'] == 'Обновлено' and d2['entry']['title'] == 'Тест записи'}
    def h46():
        _, d = req('GET', '/api/plots/1/journal')
        e = next(x for x in d['entries'] if x['title'] == 'Тест записи')
        c1, _ = req('DELETE', f"/api/plots/1/journal/{e['id']}")
        _, d2 = req('GET', '/api/plots/1/journal')
        return {'ok': c1 == 200 and len(d2['entries']) == 4}
    t('4.1 journal: 4 записи', h41)
    t('4.2 journal tag=photo → 2', h42)
    t('4.3 journal create + tags', h43)
    t('4.4 journal create без даты → 400', h44)
    t('4.5 journal patch body', h45)
    t('4.6 journal delete → 4', h46)

    # ============================== 5. rotation (1) ========================
    def h51():
        _, d = req('GET', '/api/plots/1/rotation')
        return {'ok': len(d['objects']) == 7 and d['seasons'] == ['2027'] and len(d['plans']) == 7}
    t('5.1 rotation: объекты + планы 2027', h51)

    # ============================== 6. media (8) ===========================
    def h61():
        c, d = req('POST', '/api/media', {'filename': 'photo.png', 'data': base64.b64encode(PNG).decode(), 'plot_id': 1, 'caption': 'грядки'})
        MID['png'] = d.get('media', {}).get('id')
        m = d.get('media', {})
        return {'ok': c == 201 and m.get('ext') == 'png' and m.get('mime') == 'image/png'
                and m.get('size_bytes') == len(PNG) and m.get('url') == f"/api/media/{m.get('id')}"}
    def h62():
        c, d = req('POST', '/api/media', {'data': base64.b64encode(JPG).decode()})
        MID['jpg'] = d.get('media', {}).get('id')
        return {'ok': c == 201 and d['media']['ext'] == 'jpg' and d['media']['mime'] == 'image/jpeg'}
    def h63():
        c, d = req('POST', '/api/media', {'data': base64.b64encode(WEBP).decode()})
        MID['webp'] = d.get('media', {}).get('id')
        return {'ok': c == 201 and d['media']['ext'] == 'webp'}
    def h64():
        c, data = req('GET', f"/api/media/{MID['png']}", raw=True)
        return {'ok': c == 200 and data == PNG and LAST_CTYPE == 'image/png'}
    def h65():
        c, d = req('GET', '/api/media/9999')
        return {'ok': c == 404 and d.get('error') == 'not_found'}
    def h66():
        c, d = req('POST', '/api/media', {'data': base64.b64encode(('HELLO WORLD не картинка' * 10).encode('utf-8')).decode()})
        return {'ok': c == 400 and d.get('error') == 'unsupported_media'}
    def h67():
        big = os.urandom(MAX_MEDIA + 64)
        c, d = req('POST', '/api/media', {'data': base64.b64encode(big).decode()})
        return {'ok': c == 413 and d.get('error') == 'too_large'}
    def h68():
        c1, _ = req('DELETE', f"/api/media/{MID['png']}")
        c2, _ = req('GET', f"/api/media/{MID['png']}", expect=404)
        return {'ok': c1 == 200 and c2 == 404}
    t('6.1 media upload PNG → 201', h61)
    t('6.2 media upload JPEG', h62)
    t('6.3 media upload WebP', h63)
    t('6.4 media serve: байты + content-type', h64)
    t('6.5 media serve 404', h65)
    t('6.6 media мусор → 400 unsupported', h66)
    t('6.7 media > 4MB → 413', h67)
    t('6.8 media delete → serve 404', h68)

    # ============================== 7. devices (4) =========================
    def h71():
        c, d = req('POST', '/api/devices', {'platform': 'android', 'push_token': 'dev-and-1', 'app_version': '1.0.0'})
        DID['and'] = d.get('device', {}).get('id')
        return {'ok': c == 200 and d['device']['platform'] == 'android'}
    def h72():
        req('POST', '/api/devices', {'platform': 'android', 'push_token': 'dev-and-1', 'app_version': '1.0.1'})
        _, d = req('GET', '/api/devices')
        return {'ok': len(d['devices']) == 1 and d['devices'][0]['app_version'] == '1.0.1'}
    def h73():
        req('POST', '/api/devices', {'platform': 'ios', 'push_token': 'dev-ios-1'})
        _, d = req('GET', '/api/devices')
        return {'ok': len(d['devices']) == 2}
    def h74():
        c1, _ = req('DELETE', f"/api/devices/{DID['and']}")
        _, d = req('GET', '/api/devices')
        return {'ok': c1 == 200 and len(d['devices']) == 1 and d['devices'][0]['platform'] == 'ios'}
    t('7.1 devices register android', h71)
    t('7.2 devices upsert (тот же токен → 1 шт)', h72)
    t('7.3 devices ios → 2 шт', h73)
    t('7.4 devices delete android → 1', h74)

    # ============================== 8. notifications (5) ===================
    def h81():
        c, d = req('POST', '/api/notifications', {'title': 'Поливtomorrow', 'body': 'Томаты', 'kind': 'reminder', 'payload': {'task_id': 3}})
        NID['a'] = d.get('notification', {}).get('id')
        n = d.get('notification', {})
        return {'ok': c == 201 and n.get('kind') == 'reminder' and n.get('read_at') is None
                and n.get('payload') == {'task_id': 3}}
    def h82():
        req('POST', '/api/notifications', {'title': 'Заморозки', 'kind': 'weather'})
        c, d = req('GET', '/api/notifications')
        return {'ok': c == 200 and len(d['notifications']) == 2 and d['unread'] == 2}
    def h83():
        c, d = req('PATCH', f"/api/notifications/{NID['a']}", {'read': True})
        return {'ok': c == 200 and d['notification']['read_at'] is not None}
    def h84():
        c, d = req('GET', '/api/notifications?unread=1')
        return {'ok': c == 200 and len(d['notifications']) == 1 and d['unread'] == 1
                and d['notifications'][0]['title'] == 'Заморозки'}
    def h85():
        req('PATCH', f"/api/notifications/{NID['a']}", {'read': False})
        _, d = req('GET', '/api/notifications')
        return {'ok': d['unread'] == 2}
    t('8.1 notif create + payload', h81)
    t('8.2 notif list → 2, unread=2', h82)
    t('8.3 notif mark read', h83)
    t('8.4 notif unread filter → 1', h84)
    t('8.5 notif read:false → unread=2', h85)

    # ============================== 9. sync (3) ============================
    def h91():
        c, d = req('GET', '/api/sync/export')
        return {'ok': len(d['tasks']) == 7 and len(d['entries']) == 4 and len(d['media']) == 2
                and len(d['devices']) == 1 and d['version'] == '1.0.0'}
    def h92():
        c, d = req('POST', '/api/sync/import', {'plots': ['Тестовый участок'],
            'tasks': [{'id': 't1', 'title': 'Из прототипа', 'done': True, 'year': 2026, 'month': 5, 'day': 20, 'where': 'Теплица'}],
            'entries': [{'when': '13 июня · Теплица', 'text': 'Импорт', 'tags': ['photo']}], 's': {'streak': 6}})
        PLOT2['id'] = d.get('plot_id')
        return {'ok': d.get('ok') and d['tasks_imported'] == 1 and d['entries_imported'] == 1 and bool(PLOT2['id'])}
    def h93():
        _, d = req('GET', f"/api/plots/{PLOT2['id']}/tasks")
        task = next((x for x in d['tasks'] if x['title'] == 'Из прототипа'), None)
        return {'ok': task is not None and task['status'] == 'done' and task['due_at'] == '2026-06-20'}
    t('9.1 export: tasks/entries/media/devices', h91)
    t('9.2 import прототипного JSON', h92)
    t('9.3 import → задача с due-датой во 2-м участке', h93)

def main():
    global PORT, ROOT, TOKEN
    PORT = free_port()
    ROOT = f'http://127.0.0.1:{PORT}'
    for p in (DB,):
        if os.path.exists(p):
            os.remove(p)
    logf = open('/tmp/gd_prod_test_server.log', 'w')
    srv = subprocess.Popen([sys.executable, os.path.join(BASE, 'server.py'),
                            '--port', str(PORT), '--db', DB, '--media', MEDIA, '--noseed'],
                           env={**os.environ, 'GD_QUIET': '1'},
                           stdout=logf, stderr=subprocess.STDOUT)
    up = False
    for _ in range(100):
        time.sleep(0.1)
        try:
            urllib.request.urlopen(ROOT + '/api/health', timeout=0.5); up = True; break
        except urllib.error.HTTPError:
            up = True; break
        except Exception:
            if srv.poll() is not None: break
    if not up:
        logf.close(); srv.kill()
        print('СЕРВЕР НЕ ПОДНЯЛСЯ:'); print(open('/tmp/gd_prod_test_server.log').read()[:1500])
        sys.exit(1)
    try:
        run_tests()
    finally:
        srv.terminate(); srv.wait(timeout=5); logf.close()
        for p in (DB,):
            if os.path.exists(p): os.remove(p)
    print('\n================ ИТОГ ================')
    for ic, name, det in RESULTS:
        print(ic + ' ' + name + (f'  →  {det}' if det else ''))
    print(f'\nPASS: {PASS}  FAIL: {FAIL}')
    sys.exit(1 if FAIL else 0)

if __name__ == '__main__':
    main()
