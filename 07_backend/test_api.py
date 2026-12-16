#!/usr/bin/env python3
"""
API-тесты бэкенда: поднимают сервер на случайном свободном порту
с чистой БД и гоняют 35 проверок через urllib (stdlib-only).
Запуск: python3 test_api.py
"""
import hashlib, hmac, json, os, random, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error

BASE = os.path.dirname(os.path.abspath(__file__))
PORT = random.randint(20000, 40000)
DB = os.path.join(tempfile.gettempdir(), f'gd_test_{PORT}.db')
ROOT = f'http://127.0.0.1:{PORT}'
TOKEN = None
LAST_CODE = LAST_DATA = None
PASS = FAIL = 0
RESULTS = []

def req(method, path, body=None, token=True, expect=None):
    r = urllib.request.Request(ROOT + path, method=method,
                               data=json.dumps(body).encode() if body is not None else None,
                               headers={'Content-Type': 'application/json',
                                        **({'Authorization': 'Bearer ' + TOKEN} if token and TOKEN else {})})
    try:
        with urllib.request.urlopen(r) as resp:
            code, data = resp.status, json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        code, data = e.code, json.loads(e.read() or b'{}')
    if expect is not None and code != expect:
        RESULTS.append(('❌', f'{method} {path} → ожидался {expect}', f'получен {code}: {json.dumps(data, ensure_ascii=False)[:120]}'))
    global LAST_CODE, LAST_DATA
    LAST_CODE, LAST_DATA = code, data
    return code, data

def t(name, fn):
    global PASS, FAIL
    try:
        r = fn()
        if r is True or r is None or (isinstance(r, dict) and r.get('ok')):
            PASS += 1; RESULTS.append(('✅', name, ''))
        else:
            FAIL += 1; RESULTS.append(('❌', name, json.dumps(r, ensure_ascii=False)[:160]))
    except Exception as e:
        import traceback
        FAIL += 1; RESULTS.append(('❌', name, 'THROW: ' + str(e) + '\n' + traceback.format_exc()[-300:]))

def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p

def main():
    global PORT, TOKEN, ROOT
    PORT = free_port()
    ROOT = f'http://127.0.0.1:{PORT}'
    if os.path.exists(DB):
        os.remove(DB)
    env = {**os.environ, 'GD_QUIET': '1', 'VK_APP_SECRET': 'test_secret_123', 'VK_APP_ID': '777'}
    logf = open('/tmp/gd_test_server.log', 'w')
    srv = subprocess.Popen([sys.executable, os.path.join(BASE, 'server.py'),
                            '--port', str(PORT), '--db', DB, '--noseed'], env=env,
                           stdout=logf, stderr=subprocess.STDOUT)
    up = False
    for _ in range(100):
        time.sleep(0.1)
        try:
            urllib.request.urlopen(ROOT + '/api/health', timeout=0.5); up = True; break
        except urllib.error.HTTPError:
            up = True; break          # сервер ответил — уже достаточно
        except Exception:
            if srv.poll() is not None: break   # сервер умер на старте
    if not up:
        logf.close(); srv.kill()
        print('СЕРВЕР НЕ ПОДНЯЛСЯ:'); print(open('/tmp/gd_test_server.log').read()[:1200])
        sys.exit(1)
    try:
        run_tests()
    finally:
        srv.terminate(); srv.wait(timeout=5); logf.close()
        if os.path.exists(DB):
            os.remove(DB)
    print('\n================ ИТОГ ================')
    for ic, name, det in RESULTS:
        print(ic + ' ' + name + (f'  →  {det}' if det else ''))
    print(f'\nPASS: {PASS}  FAIL: {FAIL}')
    sys.exit(1 if FAIL else 0)

def run_tests():
    # --- health / seed / auth
    def h11():
        c, d = req('GET', '/api/health')
        return {'ok': d.get('ok') is True and d.get('plots') == 0 and c == 200}
    def h12():
        c, d = req('POST', '/api/seed')
        _, h = req('GET', '/api/health')
        return {'ok': c == 200 and d.get('seeded') and h['plots'] == 1}
    def h13():
        _, d = req('POST', '/api/seed')
        return {'ok': d['seeded'] is False}
    def h14():
        global TOKEN
        c, d = req('POST', '/api/auth/login', {'username': 'mariya', 'password': 'garden2026'})
        TOKEN = d.get('token', '')
        return {'ok': c == 200 and bool(TOKEN) and d['user']['name'] == 'Мария Садоводова'}
    def h15():
        c, d = req('POST', '/api/auth/login', {'username': 'mariya', 'password': 'nope'})
        return {'ok': c == 401 and d.get('error') == 'bad_credentials'}
    def h16():
        bak, token = TOKEN, None
        globals()['TOKEN'] = None
        try:
            c, d = req('GET', '/api/plots')
        finally:
            globals()['TOKEN'] = bak
        return {'ok': c == 401 and d.get('error') == 'no_token'}
    t('1.1 health', h11)
    t('1.2 seed (пустая БД → данные)', h12)
    t('1.3 seed повторно → seeded=False', h13)
    t('1.4 login верный', h14)
    t('1.5 login неверный пароль → 401', h15)
    t('1.6 plots без токена → 401', h16)
    # --- plots
    t('2.1 plots: 1 участок, 7 объектов', lambda: (lambda c, d: {'ok': len(d['plots']) == 1 and len(d['plots'][0]['objects']) == 7 and d['plots'][0]['name'] == 'Дача «Липки»'})(*req('GET', '/api/plots')))
    t('2.2 plot one: объекты вложены', lambda: (lambda c, d: {'ok': len(d['plot']['objects']) == 7 and d['plot']['zone_type'] == 'open_ground'})(*req('GET', '/api/plots/1')))
    t('2.3 plot one 404', lambda: {'ok': req('GET', '/api/plots/99', expect=404)[0] == 404})
    t('2.4 plot create + objects', lambda: (lambda c, d: {'ok': c == 201 and d['plot']['name'] == 'Новый сад' and len(d['plot']['objects']) == 2})(
        *req('POST', '/api/plots', {'name': 'Новый сад', 'objects': [{'name': 'Грядка № 1'}, {'name': 'Грядка № 2', 'kind': 'bed'}]})))
    t('2.5 plot patch', lambda: {'ok': req('PATCH', '/api/plots/2', {'name': 'Сад за домом'})[1]['plot']['name'] == 'Сад за домом'})
    t('2.6 plot delete → 404', lambda: {'ok': req('DELETE', '/api/plots/2')[0] == 200 and req('GET', '/api/plots/2', expect=404)[0] == 404})
    # --- tasks
    def h31():
        _, d = req('GET', '/api/plots/1/tasks')
        return {'ok': len(d['tasks']) == 7 and sum(1 for x in d['tasks'] if x['status'] == 'done') == 2}
    def h32():
        _, d = req('GET', '/api/plots/1/tasks?status=done')
        return {'ok': len(d['tasks']) == 2}
    def h33():
        _, d = req('GET', '/api/plots/1/tasks?due=2026-06-13')
        return {'ok': len(d['tasks']) == 3}
    def h34():
        c, d = req('POST', '/api/plots/1/tasks', {'title': 'Тест', 'due_at': '2026-06-20'})
        return {'ok': c == 201 and d['task']['title'] == 'Тест'}
    def h35():
        c, d = req('POST', '/api/plots/1/tasks', {'note': 'x'})
        return {'ok': c == 400}
    def h36():
        _, d = req('PATCH', '/api/plots/1/tasks/8', {'status': 'done'})
        return {'ok': d['task']['status'] == 'done' and d['task']['done_at']}
    def h37():
        c, _ = req('DELETE', '/api/plots/1/tasks/8')
        return {'ok': c == 200}
    t('3.1 tasks: 7 сид-задач, 2 done', h31)
    t('3.2 tasks?status=done', h32)
    t('3.3 tasks?due=2026-06-13', h33)
    t('3.4 task create → 201', h34)
    t('3.5 task create без title → 400', h35)
    t('3.6 task patch done → done_at', h36)
    t('3.7 task delete', h37)
    # --- journal
    def h41():
        _, d = req('GET', '/api/plots/1/journal')
        return {'ok': len(d['entries']) == 4 and d['entries'][0]['entry_date'] == '2026-06-13'}
    def h42():
        _, d = req('GET', '/api/plots/1/journal?tag=water')
        return {'ok': len(d['entries']) == 1}
    def h43():
        c, d = req('POST', '/api/plots/1/journal', {'body': 'тест', 'entry_date': '2026-06-14', 'tags': ['photo']})
        return {'ok': c == 201 and json.loads(d['entry']['tags']) == ['photo'] and d['entry']['entry_date'] == '2026-06-14'}
    def h44():
        c, _ = req('POST', '/api/plots/1/journal', {'body': 'x'})
        return {'ok': c == 400}
    def h45():
        _, d = req('GET', '/api/plots/1/journal')
        jid = d['entries'][-1]['id']
        c, _ = req('DELETE', f'/api/plots/1/journal/{jid}')
        return {'ok': c == 200}
    t('4.1 journal: 4 записи, новые первыми', h41)
    t('4.2 journal?tag=water', h42)
    t('4.3 entry create + tags JSON', h43)
    t('4.4 entry create без даты → 400', h44)
    t('4.5 entry delete', h45)
    # --- rotation
    def h51():
        _, d = req('GET', '/api/plots/1/rotation')
        return {'ok': len(d['objects']) == 7 and d['seasons'] == ['2027'] and len(d['plans']) == 7}
    t('5.1 rotation: объекты + планы 2027', h51)
    # --- sync
    def h61():
        _, d = req('GET', '/api/sync/export')
        return {'ok': len(d['tasks']) == 7 and len(d['entries']) == 4 and len(d['bed_plans']) == 7}
    _IMPORT_PLOT_ID = {}
    def h62():
        _, d = req('POST', '/api/sync/import', {'plots': ['Тестовый участок'],
              'tasks': [{'id': 't1', 'title': 'Из прототипа', 'done': True, 'year': 2026, 'month': 5, 'day': 20, 'where': 'Теплица'}],
              'entries': [{'when': '13 июня · Теплица', 'text': 'Импорт', 'tags': ['photo']}], 's': {'streak': 6}})
        _IMPORT_PLOT_ID['id'] = d['plot_id']
        return {'ok': d.get('ok') and d['tasks_imported'] == 1 and d['entries_imported'] == 1 and d['plot_id'] >= 1}
    def h63():
        _, d = req('GET', f'/api/plots/{PLOT2}/tasks')
        return {'ok': any(x['title'] == 'Из прототипа' and x['status'] == 'done' for x in d['tasks'])}
    def h64():
        _, d = req('GET', f'/api/plots/{PLOT2}/tasks')
        task = next((x for x in d['tasks'] if x['title'] == 'Из прототипа'), None)
        return {'ok': task is not None and task['due_at'] == '2026-06-20'}
    t('6.1 export: полные данные', h61)  # tasks=7+1-1=7, entries=4+1-1=4, bed_plans=7
    t('6.2 import прототипного JSON', h62)
    PLOT2 = _IMPORT_PLOT_ID.get('id', 2)
    t('6.3 import → tasks во 2-м участке', h63)
    t('6.4 import due-дата из month/day', h64)
    # --- VK sign (п. 1.2.2 Правил VK)
    VK_SECRET = 'test_secret_123'
    VK_PARAMS = {'vk_user_id': '12345', 'vk_app_id': '777',
                 'vk_ts': '1766000000', 'vk_language': 'ru'}
    def _vk_sign(p, secret=VK_SECRET):
        base = '&'.join(f'{k}={p[k]}' for k in sorted(p) if k != 'sign')
        return hmac.new(secret.encode(), base.encode(), hashlib.sha256).hexdigest()
    def h71():
        p = {**VK_PARAMS, 'sign': _vk_sign(VK_PARAMS)}
        code, d = req('POST', '/api/vk/verify', p, token=False)
        return {'ok': code == 200 and d.get('ok') is True
                and d.get('vk_user_id') == 12345 and d.get('vk_app_id') == '777',
                'got': [code, d]}
    t('7.1 verify: валидная подпись → 200 и vk_user_id', h71)
    def h72():
        p = {**VK_PARAMS, 'sign': '0' * 64}
        code, d = req('POST', '/api/vk/verify', p, token=False)
        return {'ok': code == 401 and d.get('error') == 'bad_sign', 'got': [code, d]}
    t('7.2 verify: неверная подпись → 401 bad_sign', h72)
    def h73():
        code, d = req('POST', '/api/vk/verify', dict(VK_PARAMS), token=False)
        return {'ok': code == 400 and d.get('error') == 'sign_missing', 'got': [code, d]}
    t('7.3 verify: без sign → 400 sign_missing', h73)
    def h74():
        p = {**VK_PARAMS, 'vk_user_id': '99999', 'sign': _vk_sign(VK_PARAMS)}
        code, d = req('POST', '/api/vk/verify', p, token=False)
        return {'ok': code == 401 and d.get('error') == 'bad_sign', 'got': [code, d]}
    t('7.4 verify: подмена vk_user_id ломает подпись → 401', h74)
    def h75():
        p2 = {**VK_PARAMS, 'vk_app_id': '888'}
        p = {**p2, 'sign': _vk_sign(p2)}
        code, d = req('POST', '/api/vk/verify', p, token=False)
        return {'ok': code == 401 and d.get('error') == 'wrong_app', 'got': [code, d]}
    t('7.5 verify: чужой vk_app_id → 401 wrong_app', h75)
    def h76():
        sys.path.insert(0, BASE)
        import server
        old = os.environ.pop('VK_APP_SECRET', None)
        try:
            code, d = server.App(':memory:').vk_verify({'sign': 'x'})
            return {'ok': code == 503 and d.get('error') == 'vk_secret_missing', 'got': [code, d]}
        finally:
            if old is not None:
                os.environ['VK_APP_SECRET'] = old
    t('7.6 verify: без VK_APP_SECRET → 503 vk_secret_missing', h76)

main()
