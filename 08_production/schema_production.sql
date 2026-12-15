-- ============================================================================
--  «Электронный дневник садовода» — PRODUCTION-схема (SQLite, stdlib backend)
--  Надстройка над 07_backend/schema_sqlite.sql (8 таблиц MVP):
--    + refresh_tokens   — ротация refresh-токенов (auth hardening)
--    + media            — загруженные фото (magic-byte sniffing, sha-имена)
--    + devices          — устройства с push-токенами (FCM/APNs)
--    + notifications    — outbox уведомлений
--  sync_tokens → access_tokens (token PK вместо user_id PK: сессий много)
--  Запуск: python3 server.py --fresh --port 8770
-- ============================================================================

PRAGMA foreign_keys = ON;

-- ─── users (как в MVP + avatar_url) ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    username      TEXT UNIQUE,
    password_hash TEXT NOT NULL,
    timezone      TEXT NOT NULL DEFAULT 'Europe/Moscow',
    region        TEXT,
    climate_zone  TEXT,
    avatar_url    TEXT,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ─── plots / objects / tasks / journal / plantings / bed_plans (как в MVP) ──
CREATE TABLE IF NOT EXISTS plots (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    address    TEXT,
    area_m2    REAL,
    zone_type  TEXT NOT NULL DEFAULT 'open_ground',
    privacy    TEXT NOT NULL DEFAULT 'private',
    note       TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plot_objects (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id   INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    kind      TEXT NOT NULL,
    name      TEXT NOT NULL,
    area_m2   REAL,
    sun       TEXT,
    soil      TEXT,
    note      TEXT
);

CREATE TABLE IF NOT EXISTS tasks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id    INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    note       TEXT,
    status     TEXT NOT NULL DEFAULT 'new',
    source     TEXT NOT NULL DEFAULT 'manual',
    due_at     TEXT,
    location   TEXT,
    done_at    TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_plot_due ON tasks(plot_id, due_at);

CREATE TABLE IF NOT EXISTS journal_entries (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id    INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    title      TEXT,
    body       TEXT NOT NULL DEFAULT '',
    entry_date TEXT NOT NULL,
    tags       TEXT NOT NULL DEFAULT '[]',
    photos     TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_je_plot_date ON journal_entries(plot_id, entry_date);

CREATE TABLE IF NOT EXISTS plantings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id     INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    object_id   INTEGER REFERENCES plot_objects(id) ON DELETE SET NULL,
    crop        TEXT NOT NULL,
    variety     TEXT,
    season      TEXT,
    status      TEXT NOT NULL DEFAULT 'active',
    planted_at  TEXT,
    harvested   TEXT
);

CREATE TABLE IF NOT EXISTS bed_plans (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id    INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    season     TEXT NOT NULL,
    object_id  INTEGER REFERENCES plot_objects(id) ON DELETE SET NULL,
    crop       TEXT NOT NULL,
    family     TEXT,
    note       TEXT,
    UNIQUE(plot_id, season, object_id, crop)
);

-- ─── NEW: access_tokens (было sync_tokens; теперь сессий много) ─────────────
CREATE TABLE IF NOT EXISTS access_tokens (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device     TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_at_user ON access_tokens(user_id);

-- ─── NEW: refresh_tokens (ротация: старый гасится при refresh) ──────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token      TEXT UNIQUE NOT NULL,
    device     TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL,
    revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_rt_user ON refresh_tokens(user_id);

-- ─── NEW: media (фото; файл на диске, sha-имя) ──────────────────────────────
CREATE TABLE IF NOT EXISTS media (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plot_id    INTEGER REFERENCES plots(id) ON DELETE SET NULL,
    object_id  INTEGER REFERENCES plot_objects(id) ON DELETE SET NULL,
    filename   TEXT NOT NULL,              -- исходное имя
    sha        TEXT NOT NULL,              -- sha256(data)[:16] — имя на диске
    ext        TEXT NOT NULL,              -- jpg|png|webp|gif
    mime       TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    caption    TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_media_plot ON media(plot_id);

-- ─── NEW: devices (push-регистрация) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS devices (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform   TEXT NOT NULL,              -- ios|android|web
    push_token TEXT NOT NULL,
    app_version TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen  TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, push_token)
);

-- ─── NEW: notifications (push-outbox) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL DEFAULT 'general',  -- general|task_reminder|rotation|system
    title      TEXT NOT NULL,
    body       TEXT NOT NULL DEFAULT '',
    payload    TEXT NOT NULL DEFAULT '{}',        -- JSON: deeplink, object_id…
    read_at    TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, read_at);

-- ─── NEW: feedback (обратная связь от тестеров) ─────────────────────────────
CREATE TABLE IF NOT EXISTS feedback (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,                     -- NULL для анонимных (фидбэк не привязан к юзеру)
    rating     INTEGER NOT NULL,            -- 1–5
    comment    TEXT NOT NULL DEFAULT '',
    user_name  TEXT NOT NULL DEFAULT '',    -- имя из профиля приложения
    platform   TEXT NOT NULL DEFAULT '',    -- vk|browser
    vk_user_id TEXT,                        -- VK ID если из мини-аппа
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_fb_created ON feedback(created_at);

-- ─── NEW: harvests (Касса урожая, A1) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS harvests (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id    INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    crop       TEXT NOT NULL,
    variety    TEXT,
    qty_kg     REAL NOT NULL DEFAULT 0,
    price_kg   REAL,
    harvest_date TEXT NOT NULL,
    note       TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_harv_plot ON harvests(plot_id, harvest_date);
