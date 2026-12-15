-- ============================================================================
--  «Электронный дневник садовода» — SQLite-зеркало MVP-ядра
--  Зеркалирует подмножество 01_schema/schema.sql (PostgreSQL):
--  users, plots, plot_objects, tasks, journal_entries, plantings, bed_plans
--  Остальные таблицы сообщества/справочников — этап 2 (Postgres).
--  Запуск:  sqlite3 garden.db < schema_sqlite.sql && python3 server.py
-- ============================================================================

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    username      TEXT UNIQUE,
    password_hash TEXT NOT NULL,                 -- sha256(salt+password), hex
    timezone      TEXT NOT NULL DEFAULT 'Europe/Moscow',
    region        TEXT,
    climate_zone  TEXT,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plots (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    address    TEXT,
    area_m2    REAL,
    zone_type  TEXT NOT NULL DEFAULT 'open_ground',   -- см. zone_type в PG
    privacy    TEXT NOT NULL DEFAULT 'private',       -- private|link|public
    note       TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plot_objects (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id   INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    kind      TEXT NOT NULL,               -- bed|greenhouse|tree|compost|...
    name      TEXT NOT NULL,
    area_m2   REAL,
    sun       TEXT,                        -- full_sun|partial_shade|shade
    soil      TEXT,
    note      TEXT
);

CREATE TABLE IF NOT EXISTS tasks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id    INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    note       TEXT,
    status     TEXT NOT NULL DEFAULT 'new',           -- new|in_progress|done|skipped
    source     TEXT NOT NULL DEFAULT 'manual',        -- manual|template|rotation|repeat
    due_at     TEXT,                                  -- ISO: 2026-06-13 или 2026-06-13T18:00
    location   TEXT,                                  -- «Грядка № 2», «Теплица», ...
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
    entry_date TEXT NOT NULL,                -- YYYY-MM-DD
    tags       TEXT NOT NULL DEFAULT '[]',   -- JSON-массив строк
    photos     TEXT NOT NULL DEFAULT '[]',   -- JSON-массив {src|url, caption}
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_je_plot_date ON journal_entries(plot_id, entry_date);

CREATE TABLE IF NOT EXISTS plantings (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id     INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    object_id   INTEGER REFERENCES plot_objects(id) ON DELETE SET NULL,
    crop        TEXT NOT NULL,               -- «Томаты», «Огурцы», ...
    variety     TEXT,
    season      TEXT,                        -- 2026
    status      TEXT NOT NULL DEFAULT 'active', -- planned|active|harvested|failed|archived
    planted_at  TEXT,
    harvested   TEXT
);

CREATE TABLE IF NOT EXISTS bed_plans (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    plot_id    INTEGER NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    season     TEXT NOT NULL,                -- 2027
    object_id  INTEGER REFERENCES plot_objects(id) ON DELETE SET NULL,
    crop       TEXT NOT NULL,
    family     TEXT,                         -- cuc|solanaceae|... (для ротации)
    note       TEXT,
    UNIQUE(plot_id, season, object_id, crop)
);

CREATE TABLE IF NOT EXISTS sync_tokens (
    user_id    INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token      TEXT NOT NULL,                -- bearer-токен API
    device     TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
