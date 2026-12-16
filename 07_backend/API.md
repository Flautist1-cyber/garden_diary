# API — «Электронный дневник садовода»

> **Бэкенд:** Python 3 stdlib (`http.server` + `sqlite3`), без зависимостей.
> **Запуск:** `python3 server.py --fresh --port 8765`
> **Тесты:** `python3 test_api.py` → 35/35

---

## Общие сведения

| Параметр | Значение |
|---|---|
| Base URL | `http://127.0.0.1:8765` |
| Формат | `application/json; charset=utf-8` |
| Авторизация | `Authorization: Bearer <token>` |
| CORS | `Access-Control-Allow-Origin: *` |
| Методы | GET, POST, PATCH, DELETE, OPTIONS |
| Хранение | SQLite (`garden.db`) |
| Токен | SHA-256 от `username:password`, сохраняется в `sync_tokens` |

### Публичные маршруты (без токена)

`GET /api/health`, `POST /api/auth/login`, `POST /api/seed`, `POST /api/vk/verify`

### Формат ошибок

```json
{
  "error": "not_found",
  "message": "Участок не найден"
}
```

| HTTP | `error` | Когда |
|---|---|---|
| 400 | `bad_request` | Нет обязательного поля (`name`, `title`, `entry_date`) |
| 400 | `sign_missing` | В `/api/vk/verify` нет параметра `sign` |
| 401 | `no_token` | Нет или невалиден Bearer-токен |
| 401 | `bad_credentials` | Неверный логин/пароль |
| 401 | `bad_sign` | Подпись параметров запуска VK неверна |
| 401 | `wrong_app` | `vk_app_id` не совпадает с `VK_APP_ID` сервера |
| 404 | `not_found` | Нет маршрута или ресурс не найден |
| 500 | `server` | Неизвестная ошибка |
| 503 | `vk_secret_missing` | На сервере не задан `VK_APP_SECRET` |

---

## 1. Health & Auth

### `GET /api/health`

Проверка живости. Без авторизации.

**Ответ 200:**
```json
{
  "ok": true,
  "plots": 1,
  "time": "2026-12-14T13:45:00"
}
```

### `POST /api/auth/login`

Логин → Bearer-токен. Без авторизации.

**Тело:**
```json
{
  "username": "mariya",
  "password": "garden2026",
  "device": "prototype"
}
```

| Поле | Тип | Обязательно | Описание |
|---|---|---|---|
| `username` | string | ✅ | Логин |
| `password` | string | ✅ | Пароль |
| `device` | string | — | Метка устройства (для отладки) |

**Ответ 200:**
```json
{
  "token": "a3f8c2...",
  "user": {
    "id": 1,
    "name": "Мария Садоводова",
    "username": "mariya",
    "region": "Дача «Липки», Ленобласть",
    "climate_zone": "зона 4"
  }
}
```

**Ответ 401:**
```json
{ "error": "bad_credentials", "message": "Неверный логин или пароль" }
```

### `POST /api/seed`

Заполняет демо-данными (если БД пуста). Без авторизации.

**Ответ 200:**
```json
{ "seeded": true }
```
или `{ "seeded": false }` — если данные уже есть.

---

## 2. Участки (Plots)

### `GET /api/plots`

Список участков пользователя + вложенные объекты.

**Ответ 200:**
```json
{
  "plots": [
    {
      "id": 1,
      "user_id": 1,
      "name": "Дача «Липки»",
      "address": null,
      "area_m2": 6.0,
      "zone_type": "open_ground",
      "privacy": "private",
      "note": null,
      "created_at": "2026-12-14 20:43:01",
      "objects": [
        {
          "id": 1,
          "plot_id": 1,
          "kind": "bed",
          "name": "Грядка № 1",
          "area_m2": 2.0,
          "sun": "full_sun",
          "soil": "суглинок",
          "note": "Севооборот: картофель → бобовые"
        }
      ]
    }
  ]
}
```

### `POST /api/plots`

Создать участок + объекты.

**Тело:**
```json
{
  "name": "Новый сад",
  "address": "Ленобласть, Всеволожский р-н",
  "area_m2": 8.0,
  "zone_type": "open_ground",
  "privacy": "private",
  "note": "Заметки",
  "objects": [
    { "kind": "bed", "name": "Грядка № 1", "area_m2": 2.0, "sun": "full_sun", "soil": "суглинок" },
    { "kind": "greenhouse", "name": "Теплица", "area_m2": 4.0 }
  ]
}
```

| Поле | Тип | Обязательно |
|---|---|---|
| `name` | string | ✅ |
| `address` | string | — |
| `area_m2` | number | — |
| `zone_type` | string | — (default: `open_ground`) |
| `privacy` | string | — (default: `private`) |
| `note` | string | — |
| `objects` | array | — |
| `objects[].kind` | string | — (default: `bed`) |
| `objects[].name` | string | — (default: `Грядка`) |

**Ответ 201:** `{"plot": {...}}` с вложенными `objects`.

### `GET /api/plots/:id`

Один участок с объектами.

**Ответ 200:** `{"plot": {..., "objects": [...]}}`
**Ответ 404:** `{"error": "not_found", "message": "Участок не найден"}`

### `PATCH /api/plots/:id`

Обновить поля участка.

**Тело (частичное):**
```json
{
  "name": "Сад за домом",
  "note": "Переночевали"
}
```

Допустимые поля: `name`, `address`, `area_m2`, `zone_type`, `privacy`, `note`.

**Ответ 200:** `{"plot": {...}}`

### `DELETE /api/plots/:id`

Удалить участок (+ каскадно объекты, задачи, записи).

**Ответ 200:** `{"ok": true}`

---

## 3. Задачи (Tasks)

### `GET /api/plots/:id/tasks`

Задачи участка.

**Query-параметры:**

| Параметр | Пример | Описание |
|---|---|---|
| `status` | `?status=done` | Фильтр: `new`, `in_progress`, `done`, `skipped` |
| `due` | `?due=2026-06-13` | Фильтр по дедлайну (LIKE `2026-06-13%`) |

**Ответ 200:**
```json
{
  "tasks": [
    {
      "id": 1,
      "plot_id": 1,
      "title": "Пролить томаты под плёночным парником",
      "note": null,
      "status": "done",
      "source": "manual",
      "due_at": "2026-06-13T07:40",
      "location": "Парник",
      "done_at": "2026-06-13T07:40",
      "created_at": "2026-12-14 20:43:01",
      "updated_at": "2026-12-14 20:43:01"
    }
  ]
}
```

Сортировка: `due_at IS NULL` в конец, затем `due_at ASC`, затем `id ASC`.

### `POST /api/plots/:id/tasks`

Создать задачу.

**Тело:**
```json
{
  "title": "Подкормить томаты",
  "note": "Настоем золы",
  "status": "new",
  "source": "manual",
  "due_at": "2026-06-18",
  "location": "Грядка № 3"
}
```

| Поле | Тип | Обязательно |
|---|---|---|
| `title` | string | ✅ |
| `note` | string | — |
| `status` | string | — (default: `new`) |
| `source` | string | — (default: `manual`) |
| `due_at` | string | — (ISO: `2026-06-18` или `2026-06-18T18:00`) |
| `location` | string | — |

**Ответ 201:** `{"task": {...}}`

### `PATCH /api/plots/:id/tasks/:tid`

Обновить задачу.

**Тело (частичное):**
```json
{
  "status": "done"
}
```

Допустимые поля: `title`, `note`, `status`, `due_at`, `location`.

При `status: "done"` → автоматически проставляется `done_at`.
При `status != "done"` → `done_at` сбрасывается в `null`.

**Ответ 200:** `{"task": {...}}`

### `DELETE /api/plots/:id/tasks/:tid`

**Ответ 200:** `{"ok": true}`

---

## 4. Дневник (Journal)

### `GET /api/plots/:id/journal`

Записи дневника.

**Query-параметры:**

| Параметр | Пример | Описание |
|---|---|---|
| `tag` | `?tag=water` | Фильтр по тегу (поиск в JSON-массиве) |

**Ответ 200:**
```json
{
  "entries": [
    {
      "id": 1,
      "plot_id": 1,
      "title": "Первые томаты в парнике",
      "body": "Заметила первую кисть у сорта «Дубрава».",
      "entry_date": "2026-06-13",
      "tags": ["tomato", "photo"],
      "photos": [],
      "created_at": "2026-12-14 20:43:01",
      "updated_at": "2026-12-14 20:43:01"
    }
  ]
}
```

Сортировка: `entry_date DESC`, `id DESC`.

### `POST /api/plots/:id/journal`

Создать запись.

**Тело:**
```json
{
  "title": "Полив томатов",
  "body": "Пролила под корень, 2 л на куст.",
  "entry_date": "2026-06-14",
  "tags": ["water", "tomato"],
  "photos": [{"emoji": "🍅", "cls": "g-tom"}]
}
```

| Поле | Тип | Обязательно |
|---|---|---|
| `entry_date` | string | ✅ (`YYYY-MM-DD`) |
| `title` | string | — |
| `body` | string | — (default: `""`) |
| `tags` | array | — (default: `[]`) |
| `photos` | array | — (default: `[]`) |

**Ответ 201:** `{"entry": {...}}`

### `DELETE /api/plots/:id/journal/:eid`

**Ответ 200:** `{"ok": true}`

---

## 5. Севооборот (Rotation)

### `GET /api/plots/:id/rotation`

Объекты участка + планы ротации по сезонам.

**Ответ 200:**
```json
{
  "objects": [
    {
      "id": 1,
      "kind": "bed",
      "name": "Грядка № 1",
      "crops": "Картофель, Томаты"
    }
  ],
  "plans": [
    {
      "id": 1,
      "plot_id": 1,
      "season": "2027",
      "object_id": 1,
      "object_name": "Грядка № 1",
      "crop": "Фасоль",
      "family": "fab",
      "note": "Азотфиксация"
    }
  ],
  "seasons": ["2027"]
}
```

---

## 6. Синхронизация (Sync)

### `GET /api/sync/export`

Полный выгруз пользователя: участки, объекты, задачи, записи, посадки, планы.

**Ответ 200:**
```json
{
  "v": 1,
  "exported_at": "2026-12-14T13:45:00",
  "user": {
    "name": "Мария Садоводова",
    "region": "Дача «Липки», Ленобласть",
    "climate_zone": "зона 4"
  },
  "plots": [...],
  "objects": [...],
  "tasks": [...],
  "entries": [...],
  "plantings": [...],
  "bed_plans": [...]
}
```

### `POST /api/sync/import`

Импорт JSON — формат прототипа (кнопка ⬇️ Экспорт) или полный `export_payload`.

**Тело (формат прототипа):**
```json
{
  "data": {
    "plots": [{"name": "Дача «Липки»"}],
    "tasks": [
      {
        "title": "Подкормка томатов",
        "sub": "Настоем золы",
        "done": false,
        "where": "cal",
        "year": 2026,
        "month": 5,
        "day": 18,
        "status": "новая"
      }
    ],
    "entries": [
      {
        "when": "13 июня · Грядка № 3",
        "text": "Первая кисть заложилась",
        "tags": ["tomato", "photo"],
        "photos": [["🍅", "g-tom", "w2"]],
        "month": 5,
        "year": 2026
      }
    ],
    "s": {"streak": 6}
  }
}
```

**Тело (формат сервера — round-trip):**
```json
{
  "data": { ...export_payload... }
}
```

Или без обёртки `data`:
```json
{
  "plots": [...],
  "tasks": [...],
  "entries": [...]
}
```

**Маппинг полей при импорте:**

| Поле прототипа | Поле сервера | Преобразование |
|---|---|---|
| `title` | `tasks.title` | — |
| `sub` | `tasks.note` | — |
| `done: true` | `tasks.status` | → `"done"` |
| `status` | `tasks.status` | — |
| `where` | `tasks.location` | — |
| `year/month/day` | `tasks.due_at` | → `"2026-06-18"` |
| `when` | `journal_entries.entry_date` | Парсинг `"13 июня"` → `2026-06-13` |
| `text` | `journal_entries.body` | — |
| `tags` | `journal_entries.tags` | JSON-массив |
| `photos` | `journal_entries.photos` | `[["🍅","g-tom"]]` → `[{"emoji":"🍅","cls":"g-tom"}]` |

**Ответ 200:**
```json
{
  "ok": true,
  "plot_id": 1,
  "tasks_imported": 14,
  "entries_imported": 4
}
```

---

## 7. Синхронизация прототип ↔ сервер

### Функции в `index.html`

| Функция | Направление | Описание |
|---|---|---|
| `protoToApi()` | прототип → API | `Store.data()` → формат `sync/import` |
| `apiToProto(api)` | API → прототип | `sync/export` → формат `applyBackup()` |
| `syncLogin()` | — | POST `/api/auth/login` → Bearer-токен |
| `syncUpload()` | прототип → API | POST `/api/sync/import` |
| `syncDownload()` | API → прототип | GET `/api/sync/export` → `applyBackup()` → `Store.save()` |

### UI

Кнопка ☁️ в appbar → модалка с полями:
- **Адрес сервера** (default: `http://127.0.0.1:8765`)
- **Логин** (default: `mariya`)
- **Пароль** (default: `garden2026`)
- **⬆️ На сервер** — upload
- **⬇️ С сервера** — download

### Round-trip

```
1. Прототип:  Store.data()
2. Маппер:    protoToApi()        → {plots, tasks, entries, s}
3. API:       POST /api/sync/import
4. SQLite:    INSERT INTO tasks/journal_entries
5. API:       GET /api/sync/export → {plots, objects, tasks, entries, ...}
6. Маппер:    apiToProto()        → {v, tasks, entries, s}
7. Прототип:  applyBackup()       → TASKS/ENTRIES/S обновлены, DOM перерисован
```

---

## 8. curl-примеры

### Логин

```bash
curl -s -X POST http://127.0.0.1:8765/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"mariya","password":"garden2026"}' | python3 -m json.tool
```

### Список участков

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8765/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"mariya","password":"garden2026"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

curl -s http://127.0.0.1:8765/api/plots \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

### Создать задачу

```bash
curl -s -X POST http://127.0.0.1:8765/api/plots/1/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"title":"Полив огурцов","due_at":"2026-06-15","location":"Теплица"}'
```

### Закрыть задачу

```bash
curl -s -X PATCH http://127.0.0.1:8765/api/plots/1/tasks/1 \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"done"}'
```

### Создать запись дневника

```bash
curl -s -X POST http://127.0.0.1:8765/api/plots/1/journal \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"body":"Полила томаты","entry_date":"2026-06-14","tags":["water","tomato"]}'
```

### Экспорт

```bash
curl -s http://127.0.0.1:8765/api/sync/export \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

### Импорт (из файла прототипа)

```bash
curl -s -X POST http://127.0.0.1:8765/api/sync/import \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d @dnevnik-saovoda.json
```

---

## 9. Схема БД (SQLite)

```
users ──────┬── plots ────┬── plot_objects
            │             ├── tasks
            │             ├── journal_entries
            │             ├── plantings
            │             └── bed_plans
            └── sync_tokens
```

| Таблица | Назначение |
|---|---|
| `users` | Пользователи (id, name, username, password_hash, region, climate_zone) |
| `plots` | Участки (user_id, name, address, area_m2, zone_type, privacy) |
| `plot_objects` | Объекты участка (plot_id, kind, name, area_m2, sun, soil) |
| `tasks` | Задачи (plot_id, title, note, status, source, due_at, location, done_at) |
| `journal_entries` | Записи дневника (plot_id, title, body, entry_date, tags JSON, photos JSON) |
| `plantings` | Посадки (plot_id, object_id, crop, variety, season, status) |
| `bed_plans` | Планы севооборота (plot_id, season, object_id, crop, family) |
| `sync_tokens` | Bearer-токены (user_id PK, token, device) |

---

## 10. VK Mini App — проверка подписи запуска

Правила VK (п. 1.2.2) требуют авторизовывать пользователя по параметрам
запуска и проверять подпись `sign`. Подпись считается с секретом приложения,
поэтому живёт только на сервере.

**Переменные окружения сервера:**

| Переменная | Обязательна | Назначение |
|---|---|---|
| `VK_APP_SECRET` | да, для `/api/vk/verify` | секрет приложения из кабинета VK |
| `VK_APP_ID` | нет | если задан, `vk_app_id` в параметрах обязан совпасть |

Запуск: `VK_APP_SECRET=... VK_APP_ID=... python3 server.py --port 8765`

### `POST /api/vk/verify`

Публичный маршрут (без Bearer-токена). На вход — все параметры запуска VK
как JSON-объект (строковые значения, `sign` включён).

**Тело:**
```json
{
  "vk_user_id": "12345",
  "vk_app_id": "777",
  "vk_ts": "1766000000",
  "vk_language": "ru",
  "sign": "<hex HMAC-SHA256>"
}
```

Алгоритм: убрать `sign`, отсортировать остальные ключи по алфавиту, склеить
`key=value` через `&`, посчитать HMAC-SHA256 с `VK_APP_SECRET` в hex и
сравнить с `sign` за постоянное время.

**Ответ 200:**
```json
{
  "ok": true,
  "vk_user_id": 12345,
  "vk_app_id": "777",
  "vk_ts": "1766000000"
}
```

**Ошибки:** `400 sign_missing`, `401 bad_sign`, `401 wrong_app`,
`503 vk_secret_missing`.

---

*19 маршрутов · 17 хендлеров · 35 тестов · Python 3 stdlib*
