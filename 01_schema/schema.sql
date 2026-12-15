-- ============================================================================
--  «Электронный дневник садовода» — схема базы данных
--  PostgreSQL 15+  ·  файл 001_schema.sql
-- ----------------------------------------------------------------------------
--  Домены:
--    1. Пользователи и участки   (users, plots, zones, plot_objects)
--    2. Растительный справочник  (plant_families, plants, plant_varieties,
--                                 threats, plant_threats,
--                                 agrochemicals, agrochemical_*)
--    3. Медиа                    (media — полиморфные фото/видео)
--    4. База знаний              (article_categories, articles, article_links)
--    5. Задачи и уход            (task_templates, tasks, care_events,
--                                 fertilizers, fertilizer_compatibility, goals)
--    6. Садоводство              (plantings, plant_instances, harvests,
--                                 bed_plans, catalog_entries, journal_entries)
--    7. Сообщество               (post_topics, posts, comments, reactions,
--                                 follows, saved_posts)
--    8. Система                  (push_tokens, notifications, user_devices,
--                                 data_exports)
-- ----------------------------------------------------------------------------
--  Соглашения:
--    * uuid PK везде, где естьFK; identity PK — в справочных таблицах.
--    * created_at/updated_at; updated_at проставляет триггер (раздел 17).
--    * likes/comments_count в posts — денормализация (обновляет приложение).
--    * fertilizer_compatibility: пары храним с проверкой a < b.
--    * Офлайн-синк: сервер — источник истины; клиент шлёт дельты,
--      конфликты решаются по server-времени (LWW), see 04_architecture.
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- ============================================================================
-- 0. ENUM
-- ============================================================================

CREATE TYPE privacy_level   AS ENUM ('private', 'link', 'public');   -- видимость участка/поста
CREATE TYPE zone_type       AS ENUM ('open_ground','greenhouse','cold_frame','garden','orchard','berries','containers','indoor','lawn','other');
CREATE TYPE object_type     AS ENUM ('bed','flowerbed','greenhouse','tree','shrub','compost','path','water','storage','container','bench','other');
CREATE TYPE plant_category  AS ENUM ('vegetable','greens','berry','fruit_tree','ornamental','flower','cover_crop','other');
CREATE TYPE sun_need        AS ENUM ('full_sun','partial_shade','shade');
CREATE TYPE water_need      AS ENUM ('low','medium','high');
CREATE TYPE planting_method AS ENUM ('seed','seedling','cutting','divider','graft','other');
CREATE TYPE planting_status AS ENUM ('planned','active','harvested','failed','archived');
CREATE TYPE care_type       AS ENUM ('sowing','transplant','watering','feeding','pruning','treatment','thinning','hilling','mulching','loosening','weeding','harvest','other');
CREATE TYPE task_status     AS ENUM ('new','in_progress','done','skipped');
CREATE TYPE task_source     AS ENUM ('manual','template','rotation','repeat');
CREATE TYPE goal_period     AS ENUM ('week','month','season','year');
CREATE TYPE goal_status     AS ENUM ('active','done','archived');
CREATE TYPE variety_status  AS ENUM ('planted','liked','not_liked','want_try','buy');
CREATE TYPE threat_kind     AS ENUM ('insect','disease','fungus','animal','weed');
CREATE TYPE fertilizer_type AS ENUM ('organic','mineral','complex','micro');
CREATE TYPE article_status  AS ENUM ('draft','published','archived');
CREATE TYPE media_kind      AS ENUM ('photo','video');
CREATE TYPE media_owner     AS ENUM ('user','plot','object','planting','instance','harvest','journal','post','comment','article','threat','bed_plan','plant');
CREATE TYPE device_platform AS ENUM ('ios','android','web');
CREATE TYPE export_status   AS ENUM ('requested','in_progress','ready','failed');

-- ============================================================================
-- 1. ПОЛЬЗОВАТЕЛИ И УЧАСТКИ
-- ============================================================================

CREATE TABLE users (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            text        NOT NULL,
    username        text,
    email           text,
    password_hash   text,
    phone           text,
    bio             text,
    timezone        text        NOT NULL DEFAULT 'Europe/Moscow',
    region          text,                             -- населённый пункт / область
    climate_zone    text,                             -- климатическая зона (USDA/СПб и т.п.)
    avatar_media_id uuid,                             -- FK добавлен после таблицы media
    settings        jsonb       NOT NULL DEFAULT '{}'::jsonb,
        -- {"lang":"ru","units":"metric","notify_push":true,"notify_email":false,...}
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CHECK (email IS NOT NULL OR password_hash IS NOT NULL OR phone IS NOT NULL)
);
CREATE UNIQUE INDEX users_email_lower_key    ON users (lower(email))    WHERE email    IS NOT NULL;
CREATE UNIQUE INDEX users_username_lower_key ON users (lower(username)) WHERE username IS NOT NULL;

-- Участок: «Дача», «Теплица», «Огород родителей»
CREATE TABLE plots (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       uuid        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name          text        NOT NULL,
    description   text,
    location_name text,
    latitude      numeric(9,6),
    longitude     numeric(9,6),
    climate_zone  text,
    area_sqm      numeric(8,1),
    soil_type     text,                               -- суглинок / песчаная / ...
    soil_ph       numeric(3,1),
    sunlight      sun_need,
    features      text[]      NOT NULL DEFAULT '{}',  -- '{greenhouse,beds,garden,containers}'
    privacy       privacy_level NOT NULL DEFAULT 'private',
    is_default    boolean     NOT NULL DEFAULT false,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plots_user_idx ON plots(user_id);
CREATE UNIQUE INDEX plots_default_one_per_user ON plots(user_id) WHERE is_default;

-- ============================================================================
-- 2. ЗОНЫ И ОБЪЕКТЫ УЧАСТКА
-- ============================================================================

CREATE TABLE zones (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plot_id     uuid        NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    name        text        NOT NULL,
    type        zone_type   NOT NULL DEFAULT 'open_ground',
    description text,
    sort_order  int         NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX zones_plot_idx ON zones(plot_id);

-- Грядка, клумба, теплица, дерево, компостер и т.д.
-- Правка схемы не теряет историю: старые записи ссылаются на конкретный объект,
-- а is_active/valid_from/valid_to описывают версии плана.
CREATE TABLE plot_objects (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plot_id      uuid        NOT NULL REFERENCES plots(id)   ON DELETE CASCADE,
    zone_id      uuid                 REFERENCES zones(id)   ON DELETE SET NULL,
    type         object_type NOT NULL,
    name         text        NOT NULL,
    description  text,
    -- размеры: в клетках схемы ИЛИ в метрах (заполняется одно из двух)
    grid_cols    int,  grid_rows    int,          -- клетчатая схема
    length_m     numeric(6,2), width_m numeric(6,2),  -- реальные размеры, м
    -- позиция на плане (в клетках)
    pos_x        int,    pos_y int,
    notes        text,
    plan_hint    text,                             -- «в следующем году — корнеплоды»
    is_active    boolean   NOT NULL DEFAULT true,
    valid_from   date      NOT NULL DEFAULT CURRENT_DATE,
    valid_to     date,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CHECK (valid_to IS NULL OR valid_to >= valid_from)
);
CREATE INDEX objects_plot_idx  ON plot_objects(plot_id) WHERE is_active;
CREATE INDEX objects_zone_idx  ON plot_objects(zone_id);
CREATE INDEX objects_type_idx  ON plot_objects(plot_id, type) WHERE is_active;

-- ============================================================================
-- 3. РАСТИТЕЛЬНЫЙ СПРАВОЧНИК
-- ============================================================================

CREATE TABLE plant_families (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        text NOT NULL UNIQUE,               -- Паслёновые
    latin_name  text,
    description text
);

-- Культура/вид: томат, огурец, сидерат...
CREATE TABLE plants (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    family_id       bigint REFERENCES plant_families(id) ON DELETE SET NULL,
    name            text NOT NULL,
    latin_name      text,
    category        plant_category NOT NULL DEFAULT 'vegetable',
    sun_need        sun_need   NOT NULL DEFAULT 'full_sun',
    water_need      water_need NOT NULL DEFAULT 'medium',
    soil_ph_min     numeric(3,1),
    soil_ph_max     numeric(3,1),
    spacing_cm      int,
    season_days     int,                            -- от высадки до сбора
    nitrogen_group  smallint CHECK (nitrogen_group BETWEEN 1 AND 3),
        -- 1 — «плут» (агрессивный потребитель N), 2 — средняя, 3 — «неприхотливый»/бобовые
    rotation_hint   text,                           -- рекомендуемые предшественники/последователи
    description     text,
    is_active       boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX plants_name_key ON plants (lower(name));
CREATE INDEX plants_family_idx ON plants(family_id);
CREATE INDEX plants_category_idx ON plants(category) WHERE is_active;

-- Сорт (справочный или созданный пользователем)
CREATE TABLE plant_varieties (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plant_id      bigint NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    name          text   NOT NULL,                  -- «Чёрный принц»
    description   text,
    ripening_days int,
    colors        text[],
    created_by    uuid REFERENCES users(id) ON DELETE SET NULL,  -- NULL = справочный
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX varieties_ref_key  ON plant_varieties(plant_id, lower(name)) WHERE created_by IS NULL;
CREATE UNIQUE INDEX varieties_user_key ON plant_varieties(plant_id, lower(name), created_by) WHERE created_by IS NOT NULL;
CREATE INDEX varieties_plant_idx ON plant_varieties(plant_id);

-- ============================================================================
-- 4. ВРЕДИТЕЛИ, БОЛЕЗНИ И ЗАЩИТА
-- ============================================================================

CREATE TABLE threats (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind          threat_kind NOT NULL,
    name          text NOT NULL,                    -- Колорадский жук, фитофтороз...
    latin_name    text,
    description   text,
    overwintering text,                             -- где зимует
    control       text,                             -- нехимические меры
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX threats_name_key ON threats(kind, lower(name));

CREATE TABLE plant_threats (
    plant_id       bigint NOT NULL REFERENCES plants(id)  ON DELETE CASCADE,
    threat_id      uuid   NOT NULL REFERENCES threats(id) ON DELETE CASCADE,
    susceptibility smallint CHECK (susceptibility BETWEEN 1 AND 3),  -- 1 слабая — 3 высокая
    PRIMARY KEY (plant_id, threat_id)
);
CREATE INDEX plant_threats_threat_idx ON plant_threats(threat_id);

-- Средства защиты растений (препараты)
CREATE TABLE agrochemicals (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name                text NOT NULL,
    active_ingredient   text,
    group_name          text,                       -- химическая группа
    form                text,                       -- эмульсия, порошок...
    manufacturer        text,
    registration_number text,
    region_code         text,                       -- страна/регион регистрации
    waiting_days        int CHECK (waiting_days >= 0),      -- срок ожидания, дней
    min_interval_days   int CHECK (min_interval_days >= 0), -- мин. интервал между обработками
    max_treatments      int CHECK (max_treatments >= 0),    --.max обработок за сезон
    instructions_url    text,
    status              text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','archived')),
    valid_from          date,
    valid_to            date,
    notes               text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agro_name_idx ON agrochemicals(lower(name));
CREATE UNIQUE INDEX agro_reg_key ON agrochemicals(registration_number, region_code) WHERE registration_number IS NOT NULL;

CREATE TABLE agrochemical_threats (
    agrochemical_id uuid   NOT NULL REFERENCES agrochemicals(id) ON DELETE CASCADE,
    threat_id       uuid   NOT NULL REFERENCES threats(id)       ON DELETE CASCADE,
    effectiveness   smallint CHECK (effectiveness BETWEEN 1 AND 3),
    PRIMARY KEY (agrochemical_id, threat_id)
);

-- Применение препарата на культуре (со своим сроком ожидания)
CREATE TABLE agrochemical_crops (
    agrochemical_id uuid   NOT NULL REFERENCES agrochemicals(id) ON DELETE CASCADE,
    plant_id        bigint NOT NULL REFERENCES plants(id)        ON DELETE CASCADE,
    waiting_days    int,
    max_treatments  int,
    min_interval_days int,
    note            text,
    PRIMARY KEY (agrochemical_id, plant_id)
);
CREATE INDEX agro_crops_plant_idx ON agrochemical_crops(plant_id);

-- ============================================================================
-- 5. МЕДИА (полиморфное хранилище фото/видео)
-- ============================================================================

CREATE TABLE media (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_type    media_owner NOT NULL,
    owner_id      uuid        NOT NULL,
    kind          media_kind  NOT NULL DEFAULT 'photo',
    s3_key        text        NOT NULL,             -- объект в S3-совместимом хранилище
    thumb_s3_key  text,                             -- миниатюра
    mime          text,
    width         int,
    height        int,
    bytes         bigint,
    checksum      text,                             -- SHA-256 для дедупликации и офлайн-синка
    taken_at      timestamptz,                      -- когда снято
    taken_date    date,
    caption       text,
    sort_order    int         NOT NULL DEFAULT 0,
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_owner_idx ON media(owner_type, owner_id, sort_order);
CREATE INDEX media_taken_idx ON media(owner_type, owner_id, taken_date);

ALTER TABLE users
    ADD CONSTRAINT users_avatar_fk FOREIGN KEY (avatar_media_id) REFERENCES media(id) ON DELETE SET NULL;

-- ============================================================================
-- 6. БАЗА ЗНАНИЙ
-- ============================================================================

CREATE TABLE article_categories (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    parent_id  bigint REFERENCES article_categories(id) ON DELETE CASCADE,
    name       text NOT NULL,
    slug       text UNIQUE,
    icon       text,
    sort_order int  NOT NULL DEFAULT 0
);

CREATE TABLE articles (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id    bigint REFERENCES article_categories(id) ON DELETE SET NULL,
    title          text NOT NULL,
    slug           text UNIQUE NOT NULL,
    excerpt        text,
    body_md        text,
    cover_media_id uuid REFERENCES media(id) ON DELETE SET NULL,
    region         text,                            -- NULL = для всех регионов
    status         article_status NOT NULL DEFAULT 'draft',
    published_at   timestamptz,
    views          int NOT NULL DEFAULT 0,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX articles_category_idx ON articles(category_id, status);
CREATE INDEX articles_published_idx ON articles(published_at DESC) WHERE status = 'published';
CREATE INDEX articles_search_idx ON articles
    USING gin (to_tsvector('russian', coalesce(title,'') || ' ' || coalesce(excerpt,'')));

-- Связи между статьями (related / parent / child)
CREATE TABLE article_links (
    article_id       uuid NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    linked_article_id uuid NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
    kind             text NOT NULL DEFAULT 'related' CHECK (kind IN ('related','parent','child')),
    PRIMARY KEY (article_id, linked_article_id)
);

-- ============================================================================
-- 7. ШАБЛОНЫ И ЗАДАЧИ, ЦЕЛИ
-- ============================================================================

-- Шаблоны работ для регионального календаря:
-- либо абсолютное окно (start_month..end_month), либо окно относительно события
-- (например, высадка = event 'transplant', days_from_event = -10).
CREATE TABLE task_templates (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plant_id        bigint NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    work            care_type NOT NULL,
    title           text NOT NULL,
    description     text,
    region_code     text,                           -- NULL = все регионы
    climate_zone    text,
    start_month     int CHECK (start_month BETWEEN 1 AND 12),
    end_month       int CHECK (end_month   BETWEEN 1 AND 12),
    event           care_type,                      -- событие-якорь для относительного окна
    days_from_event int,                            -- отрицательное = до события
    priority        smallint NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
    is_active       boolean NOT NULL DEFAULT true
);
CREATE INDEX templates_plant_idx ON task_templates(plant_id) WHERE is_active;
CREATE INDEX templates_region_idx ON task_templates(region_code, start_month) WHERE is_active;

CREATE TABLE tasks (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plot_id        uuid REFERENCES plots(id)          ON DELETE CASCADE,
    object_id      uuid REFERENCES plot_objects(id)   ON DELETE SET NULL,
    planting_id    uuid,                             -- FK добавлен после plantings
    template_id    uuid REFERENCES task_templates(id) ON DELETE SET NULL,
    source         task_source NOT NULL DEFAULT 'manual',
    title          text NOT NULL,
    description    text,
    work           care_type,
    due_start      date,                             -- начало «окна» работ
    due_date       date,                             -- целевая дата
    due_end        date,                             -- конец «окна» (сроки примерные!)
    status         task_status NOT NULL DEFAULT 'new',
    priority       smallint NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
    recurrence     jsonb,                            -- null | {"freq":"weekly","interval":1,"days":[6]}
    reminder_at    timestamptz,
    remind_push    boolean NOT NULL DEFAULT true,
    remind_email   boolean NOT NULL DEFAULT false,
    completed_at   timestamptz,
    completed_note text,                             -- «факт. состояние растений важнее даты»
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CHECK (due_start IS NULL OR due_date IS NULL OR due_end IS NULL
           OR (due_start <= due_date AND due_date <= due_end))
);
CREATE INDEX tasks_user_due_idx  ON tasks(user_id, status, due_date);
CREATE INDEX tasks_user_plot_idx ON tasks(user_id, plot_id);
CREATE INDEX tasks_object_idx    ON tasks(object_id) WHERE status <> 'done';

-- Цели на неделю/месяц/сезон
CREATE TABLE goals (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plot_id      uuid REFERENCES plots(id) ON DELETE CASCADE,
    title        text NOT NULL,
    description  text,
    period       goal_period NOT NULL,
    starts_on    date NOT NULL,
    ends_on      date NOT NULL,
    status       goal_status NOT NULL DEFAULT 'active',
    progress_pct smallint CHECK (progress_pct BETWEEN 0 AND 100),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CHECK (ends_on >= starts_on)
);
CREATE INDEX goals_user_idx ON goals(user_id, status, ends_on);

-- ============================================================================
-- 8. ПОСАДКИ, ЭКЗЕМПЛЯРЫ, УРОЖАЙ
-- ============================================================================

CREATE TABLE plantings (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plot_id         uuid NOT NULL REFERENCES plots(id) ON DELETE CASCADE,
    object_id       uuid REFERENCES plot_objects(id) ON DELETE SET NULL,   -- грядка
    plant_id        bigint NOT NULL REFERENCES plants(id) ON DELETE RESTRICT,
    variety_id      uuid REFERENCES plant_varieties(id) ON DELETE SET NULL,
    method          planting_method NOT NULL DEFAULT 'seedling',
    sow_date        date,
    sprouts_date    date,
    transplant_date date,
    harvest_start   date,
    harvest_end     date,
    seed_source     text,
    status          planting_status NOT NULL DEFAULT 'active',
    notes           text,
    season_year     int GENERATED ALWAYS AS
                    (extract(year FROM coalesce(sow_date, transplant_date))::int) STORED,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plantings_object_idx  ON plantings(object_id);
CREATE INDEX plantings_plot_season ON plantings(plot_id, season_year);
CREATE INDEX plantings_plant_idx   ON plantings(plant_id, season_year);

-- Задачи ссылаются на посадку
ALTER TABLE tasks
    ADD CONSTRAINT tasks_planting_fk FOREIGN KEY (planting_id) REFERENCES plantings(id) ON DELETE SET NULL;

-- Дерево/куст как экземпляр, живущий годами (урожай собираем по нему)
CREATE TABLE plant_instances (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    object_id    uuid NOT NULL REFERENCES plot_objects(id) ON DELETE CASCADE, --(tree/shrub)
    plot_id      uuid NOT NULL REFERENCES plots(id)        ON DELETE CASCADE,
    plant_id     bigint NOT NULL REFERENCES plants(id),
    variety_id   uuid REFERENCES plant_varieties(id),
    planted_date date,
    planted_year int,
    origin       text,                              -- откуда саженец
    is_alive     boolean NOT NULL DEFAULT true,
    notes        text,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX instances_object_idx ON plant_instances(object_id);
CREATE INDEX instances_plot_idx   ON plant_instances(plot_id);

CREATE TABLE harvests (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    instance_id  uuid REFERENCES plant_instances(id) ON DELETE CASCADE,
    planting_id  uuid REFERENCES plantings(id)       ON DELETE CASCADE,
    harvest_date date NOT NULL DEFAULT CURRENT_DATE,
    weight_kg    numeric(6,2),
    quality      smallint CHECK (quality BETWEEN 1 AND 5),
    notes        text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    CHECK (instance_id IS NOT NULL OR planting_id IS NOT NULL)
);
CREATE INDEX harvests_instance_idx ON harvests(instance_id);
CREATE INDEX harvests_planting_idx ON harvests(planting_id);

-- ============================================================================
-- 9. УДОБРЕНИЯ, СОВМЕСТИМОСТЬ, СОБЫТИЯ УХОДА
-- ============================================================================

CREATE TABLE fertilizers (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name             text NOT NULL,
    type             fertilizer_type NOT NULL,
    n_pct            numeric(4,1),                  -- % азота
    p_pct            numeric(4,1),                  -- % фосфора
    k_pct            numeric(4,1),                  -- % калия
    form             text,                          -- гранулы / жидкость / растворимый
    manufacturer     text,
    instructions_url text,
    notes            text,
    is_active        boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX fertilizers_name_key ON fertilizers(lower(name));

-- Пара удобрений: compatible + пояснение. Пары храним отсортированными (a < b).
CREATE TABLE fertilizer_compatibility (
    fertilizer_a bigint NOT NULL REFERENCES fertilizers(id) ON DELETE CASCADE,
    fertilizer_b bigint NOT NULL REFERENCES fertilizers(id) ON DELETE CASCADE,
    compatible   boolean NOT NULL,
    note         text,
    PRIMARY KEY (fertilizer_a, fertilizer_b),
    CHECK (fertilizer_a < fertilizer_b)
);

-- Факт ухода: полив, подкормка, обрезка, обработка...
CREATE TABLE care_events (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plot_id        uuid REFERENCES plots(id)          ON DELETE CASCADE,
    object_id      uuid REFERENCES plot_objects(id)   ON DELETE SET NULL,
    planting_id    uuid REFERENCES plantings(id)      ON DELETE CASCADE,
    instance_id    uuid REFERENCES plant_instances(id) ON DELETE CASCADE,
    task_id        uuid REFERENCES tasks(id)          ON DELETE SET NULL,   -- закрыта из задачи
    template_id    uuid REFERENCES task_templates(id) ON DELETE SET NULL,
    fertilizer_id  bigint REFERENCES fertilizers(id)  ON DELETE SET NULL,
    agrochemical_id uuid REFERENCES agrochemicals(id) ON DELETE SET NULL,
    type           care_type NOT NULL,
    event_date     timestamptz NOT NULL DEFAULT now(),
    product        text,                              -- название «с колена»
    dosage         text,
    notes          text,
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX care_events_planting_idx  ON care_events(planting_id, event_date);
CREATE INDEX care_events_object_idx    ON care_events(object_id, event_date);
CREATE INDEX care_events_instance_idx  ON care_events(instance_id, event_date);
CREATE INDEX care_events_user_idx      ON care_events(user_id, event_date DESC);
CREATE INDEX care_events_task_idx      ON care_events(task_id) WHERE task_id IS NOT NULL;

-- ============================================================================
-- 10. ПЛАНЫ ГРЯДОК (севооборот: что сажаем следующим годом)
-- ============================================================================

CREATE TABLE bed_plans (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    object_id     uuid NOT NULL REFERENCES plot_objects(id) ON DELETE CASCADE,
    plot_id       uuid NOT NULL REFERENCES plots(id)        ON DELETE CASCADE,
    user_id       uuid NOT NULL REFERENCES users(id)        ON DELETE CASCADE,
    plant_id      bigint NOT NULL REFERENCES plants(id),
    variety_id    uuid REFERENCES plant_varieties(id),
    planned_year  int    NOT NULL,
    note          text,
    rotation_note text,                              -- почему overridden рекомендацию
    status        text NOT NULL DEFAULT 'planned'
                  CHECK (status IN ('planned','accepted','declined','done')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (object_id, plant_id, planned_year)
);
CREATE INDEX bed_plans_year_idx ON bed_plans(planned_year);
CREATE INDEX bed_plans_object_idx ON bed_plans(object_id);

-- ============================================================================
-- 11. ЛИЧНЫЙ КАТАЛОГ СОРТОВ И ОЦЕНКИ
-- ============================================================================

CREATE TABLE catalog_entries (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plant_id          bigint NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    variety_id        uuid REFERENCES plant_varieties(id) ON DELETE CASCADE,
    custom_name       text,                          -- свой сорт, если variety_id NULL
    status            variety_status NOT NULL DEFAULT 'want_try',
    rating            smallint CHECK (rating BETWEEN 1 AND 5),            -- общая
    taste_rating      smallint CHECK (taste_rating BETWEEN 1 AND 5),
    yield_rating      smallint CHECK (yield_rating BETWEEN 1 AND 5),
    resistance_rating smallint CHECK (resistance_rating BETWEEN 1 AND 5),
    care_ease_rating  smallint CHECK (care_ease_rating BETWEEN 1 AND 5),
    comment           text,
    season_year       int,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX catalog_with_variety ON catalog_entries(user_id, plant_id, variety_id)
    WHERE variety_id IS NOT NULL;
CREATE UNIQUE INDEX catalog_without_variety ON catalog_entries(user_id, plant_id)
    WHERE variety_id IS NULL;
CREATE INDEX catalog_status_idx ON catalog_entries(user_id, status);

-- ============================================================================
-- 12. ДНЕВНИК
-- ============================================================================

CREATE TABLE journal_entries (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plot_id      uuid REFERENCES plots(id)          ON DELETE CASCADE,
    object_id    uuid REFERENCES plot_objects(id)   ON DELETE SET NULL,
    planting_id  uuid REFERENCES plantings(id)      ON DELETE CASCADE,
    instance_id  uuid REFERENCES plant_instances(id) ON DELETE CASCADE,
    entry_date   date NOT NULL DEFAULT CURRENT_DATE,
    body         text NOT NULL,
    mood         smallint CHECK (mood BETWEEN 1 AND 5),
    is_pinned    boolean NOT NULL DEFAULT false,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX journal_feed_idx ON journal_entries(user_id, entry_date DESC);
CREATE INDEX journal_object_idx ON journal_entries(object_id, entry_date DESC);
CREATE INDEX journal_planting_idx ON journal_entries(planting_id, entry_date DESC);

-- ============================================================================
-- 13. СООБЩЕСТВО
-- ============================================================================

CREATE TABLE post_topics (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       text NOT NULL UNIQUE,
    slug       text UNIQUE,
    icon       text,
    sort_order int  NOT NULL DEFAULT 0
);

CREATE TABLE posts (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id         uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic_id          bigint REFERENCES post_topics(id) ON DELETE SET NULL,
    plot_id           uuid REFERENCES plots(id)          ON DELETE SET NULL, -- «раскрыть» схему участка
    source_journal_id uuid REFERENCES journal_entries(id) ON DELETE SET NULL, -- пост из записи дневника
    title             text,
    body_md           text NOT NULL,
    visibility        privacy_level NOT NULL DEFAULT 'public',
    share_token       text UNIQUE DEFAULT encode(gen_random_bytes(8), 'hex'), -- для 'link'
    likes_count       int NOT NULL DEFAULT 0,        -- денормализация
    comments_count    int NOT NULL DEFAULT 0,        -- денормализация
    status            text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published')),
    published_at      timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX posts_feed_idx   ON posts(topic_id, published_at DESC) WHERE status = 'published';
CREATE INDEX posts_author_idx ON posts(author_id, published_at DESC);

CREATE TABLE comments (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id    uuid NOT NULL REFERENCES posts(id)   ON DELETE CASCADE,
    author_id  uuid NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
    parent_id  uuid REFERENCES comments(id)         ON DELETE CASCADE,   -- ответ на комментарий
    body       text NOT NULL,
    deleted_at timestamptz,                             -- мягкое удаление
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comments_post_idx ON comments(post_id, created_at);

CREATE TABLE reactions (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id    uuid REFERENCES posts(id)    ON DELETE CASCADE,
    comment_id uuid REFERENCES comments(id) ON DELETE CASCADE,
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    emoji      text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((post_id IS NULL) <> (comment_id IS NULL))   -- ровно один владелец
);
CREATE UNIQUE INDEX reactions_post_key    ON reactions(post_id, user_id, emoji)    WHERE post_id IS NOT NULL;
CREATE UNIQUE INDEX reactions_comment_key ON reactions(comment_id, user_id, emoji) WHERE comment_id IS NOT NULL;

CREATE TABLE follows (
    follower_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    author_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, author_id),
    CHECK (follower_id <> author_id)
);
CREATE INDEX follows_author_idx ON follows(author_id);

CREATE TABLE saved_posts (
    user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_id  uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, post_id)
);

-- ============================================================================
-- 14. УСТРОЙСТВА, УВЕДОМЛЕНИЯ, ЭКСПОРТ
-- ============================================================================

CREATE TABLE push_tokens (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform     device_platform NOT NULL,
    token        text NOT NULL UNIQUE,
    device_name  text,
    app_version  text,
    last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type       text NOT NULL,        -- task_due, weather_alert, comment, reaction, follow...
    title      text NOT NULL,
    body       text,
    payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
    read_at    timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications(user_id, created_at DESC) WHERE read_at IS NULL;

-- Устройства для офлайн-синхронизации: курсор = последняя обработанная дельта
CREATE TABLE user_devices (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    platform     device_platform NOT NULL,
    device_name  text,
    app_version  text,
    last_sync_at timestamptz,
    sync_cursor  text,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX devices_user_idx ON user_devices(user_id);

CREATE TABLE data_exports (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status       export_status NOT NULL DEFAULT 'requested',
    s3_key       text,
    bytes        bigint,
    requested_at timestamptz NOT NULL DEFAULT now(),
    finished_at  timestamptz
);
CREATE INDEX exports_user_idx ON data_exports(user_id, requested_at DESC);

-- ============================================================================
-- 15. ПРЕДСТАВЛЕНИЯ (отчёты и подсказки севооборота)
-- ============================================================================

-- История грядки: культуры по годам + суммарный урожай
CREATE VIEW v_bed_history AS
SELECT
    po.plot_id,
    po.id            AS object_id,
    po.name          AS object_name,
    pl.season_year   AS year,
    pl.id            AS planting_id,
    pl.plant_id,
    c.name           AS plant,
    v.name           AS variety,
    c.family_id,
    fam.name         AS family,
    pl.method,
    pl.sow_date,
    pl.transplant_date,
    pl.harvest_end,
    pl.status,
    (SELECT round(sum(h.weight_kg), 1) FROM harvests h WHERE h.planting_id = pl.id) AS total_weight_kg
FROM plantings pl
JOIN plot_objects po   ON po.id  = pl.object_id
JOIN plants c          ON c.id   = pl.plant_id
LEFT JOIN plant_families fam ON fam.id = c.family_id
LEFT JOIN plant_varieties v  ON v.id   = pl.variety_id;

-- Предупреждения севооборота: одна семья на одном объекте с интервалом ≤ 3 лет
CREATE VIEW v_rotation_warnings AS
SELECT
    a.object_id,
    a.object_name,
    a.plant_id,
    a.plant  AS plant_recent,
    a.year   AS year_recent,
    b.plant  AS plant_old,
    b.year   AS year_old,
    fam.name AS family,
    (a.year - b.year) AS gap_years
FROM v_bed_history a
JOIN v_bed_history b ON b.object_id = a.object_id
JOIN plants pa ON pa.id = a.plant_id
JOIN plants pb ON pb.id = b.plant_id AND pb.family_id = pa.family_id
JOIN plant_families fam ON fam.id = pa.family_id
WHERE b.year < a.year AND (a.year - b.year) <= 3;

-- ============================================================================
-- 16. ТРИГГЕРЫ updated_at
-- ============================================================================

CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'users','plots','zones','plot_objects','plants','plant_varieties','threats',
        'articles','agrochemicals','tasks','goals','catalog_entries','bed_plans',
        'journal_entries','plantings','plant_instances','posts','comments'
    ]
    LOOP
        EXECUTE format(
            'CREATE TRIGGER trg_%I_updated BEFORE UPDATE ON %I
             FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
    END LOOP;
END $$;

COMMIT;
