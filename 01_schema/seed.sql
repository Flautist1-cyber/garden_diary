-- ============================================================================
--  «Электронный дневник садовода» — демо-данные справочников
--  PostgreSQL 15+  ·  файл 002_seed.sql  (запускать после schema.sql)
-- ============================================================================
BEGIN;

-- ----------------------------------------------------------------------------
-- Семейства
-- ----------------------------------------------------------------------------
INSERT INTO plant_families (name, latin_name) VALUES
 ('Паслёновые','Solanaceae'), ('Тыквенные','Cucurbitaceae'),
 ('Астровые','Asteraceae'),   ('Зонтичные','Apiaceae'),
 ('Капустные','Brassicaceae'),('Бобовые','Fabaceae'),
 ('Амариллисовые','Amaryllidaceae'), ('Розовые','Rosaceae'),
 ('Злаковые','Poaceae'),      ('Фацелиевые','Phacelaceae');

-- ----------------------------------------------------------------------------
-- Культуры
-- ----------------------------------------------------------------------------
INSERT INTO plants (family_id, name, latin_name, category, sun_need, water_need, soil_ph_min, soil_ph_max, spacing_cm, season_days, nitrogen_group, description) VALUES
 ((SELECT id FROM plant_families WHERE name='Паслёновые'),   'Томат',          'Solanum lycopersicum',      'vegetable',  'full_sun','medium',5.5,7.0,50,110,1,'Требует подвязки и пасынкования; основной «плут» грядки.'),
 ((SELECT id FROM plant_families WHERE name='Паслёновые'),   'Перец',          'Capsicum annuum',            'vegetable',  'full_sun','medium',6.0,7.0,40,115,2,'Теплолюбив; в средней полосе лучше через рассаду.'),
 ((SELECT id FROM plant_families WHERE name='Паслёновые'),   'Баклажан',       'Solanum melongena',          'vegetable',  'full_sun','medium',5.5,6.8,50,120,1,'Самый теплолюбивый из паслёновых.'),
 ((SELECT id FROM plant_families WHERE name='Паслёновые'),   'Картофель',      'Solanum tuberosum',          'vegetable',  'full_sun','medium',5.0,6.0,30,90, 1,'Хороший предшественник после бобовых.'),
 ((SELECT id FROM plant_families WHERE name='Тыквенные'),    'Огурец',         'Cucumis sativus',            'vegetable',  'full_sun','high',  6.0,7.0,40,60, 1,'Быстрый рост; не любит застоя воды у корня.'),
 ((SELECT id FROM plant_families WHERE name='Тыквенные'),    'Кабачок',        'Cucurbita pepo',             'vegetable',  'full_sun','medium',5.5,7.0,70,55, 1,'Занимает много места; 2–3 куста на точку.'),
 ((SELECT id FROM plant_families WHERE name='Тыквенные'),    'Тыква',          'Cucurbita maxima',           'vegetable',  'full_sun','medium',5.5,7.5,90,110,1,'Поздний срок; хранение до зимы.'),
 ((SELECT id FROM plant_families WHERE name='Астровые'),     'Салат',          'Lactuca sativa',             'greens',     'partial_shade','high',6.0,7.0,20,45,3,'Первое, что сеют ранней весной.'),
 ((SELECT id FROM plant_families WHERE name='Капустные'),    'Редис',          'Raphanus sativus',           'greens',     'partial_shade','high',6.0,7.0,5,30, 3,'Быстрый цикл; good в междурядьях.'),
 ((SELECT id FROM plant_families WHERE name='Капустные'),    'Капуста',        'Brassica oleracea',          'vegetable',  'full_sun','medium',6.0,7.5,50,100,1,'Тяжёлый потребитель; любит известь.'),
 ((SELECT id FROM plant_families WHERE name='Зонтичные'),    'Морковь',        'Daucus carota',              'vegetable',  'full_sun','medium',6.0,7.0,8,95, 2,'Свежая рыхлая почва; не переносит свежий навоз.'),
 ((SELECT id FROM plant_families WHERE name='Зонтичные'),    'Петрушка',       'Petroselinum crispum',       'greens',     'partial_shade','medium',6.0,8.0,15,70,3,'Медленный старт весной.'),
 ((SELECT id FROM plant_families WHERE name='Зонтичные'),    'Укроп',          'Anethum graveolens',         'greens',     'full_sun','medium',5.0,7.0,12,45, 3,'Перо и засолка.'),
 ((SELECT id FROM plant_families WHERE name='Амариллисовые'),'Лук репчатый',   'Allium cepa',                'vegetable',  'full_sun','medium',6.0,7.5,12,110,2,'Отличный предшественник после бобовых.'),
 ((SELECT id FROM plant_families WHERE name='Амариллисовые'),'Чеснок',         'Allium sativum',             'vegetable',  'full_sun','low',   6.0,7.5,12,250,2,'Озимый посев октябрь; сбор июль.'),
 ((SELECT id FROM plant_families WHERE name='Бобовые'),      'Горох',          'Pisum sativum',              'vegetable',  'full_sun','medium',6.0,8.0,8,75,  3,'Обогащает почву азотом.'),
 ((SELECT id FROM plant_families WHERE name='Бобовые'),      'Фасоль',         'Phaseolus vulgaris',         'vegetable',  'full_sun','medium',6.0,7.0,20,70,  3,'Теплолюбивые бобовые.'),
 ((SELECT id FROM plant_families WHERE name='Розовые'),      'Земляника',      'Fragaria × ananassa',        'berry',      'full_sun','high',  5.5,6.5,30,90,  2,'Обновлять плантации раз в 3–4 года.'),
 ((SELECT id FROM plant_families WHERE name='Розовые'),      'Малина',         'Rubus idaeus',               'berry',      'full_sun','medium',5.5,6.5,80,100, 2,'Одноразовые побеги: вырезать отплодоносившие.'),
 ((SELECT id FROM plant_families WHERE name='Розовые'),      'Смородина',      'Ribes rubrum',               'berry',      'partial_shade','medium',5.5,6.5,120,90,2,'Тень спасает ягоды от пересыхания.'),
 ((SELECT id FROM plant_families WHERE name='Розовые'),      'Яблоня',         'Malus domestica',            'fruit_tree', 'full_sun','medium',5.5,7.0,350,180,2,'Формирующая обрезка ежегодно.'),
 ((SELECT id FROM plant_families WHERE name='Фацелиевые'),   'Фацелия',        'Phacelia tanacetifolia',     'cover_crop', 'full_sun','low',   5.5,7.5,5,40,  3,'Идеальный сидерат; цветёт и даёт мед.'),
 ((SELECT id FROM plant_families WHERE name='Бобовые'),      'Вика озимая',    'Vicia villosa',              'cover_crop', 'full_sun','low',   5.5,7.5,5,60,  3,'Азотфиксатор; заделка в цветение.'),
 ((SELECT id FROM plant_families WHERE name='Злаковые'),     'Рожь озимая',    'Secale cereale',             'cover_crop', 'full_sun','low',   5.0,7.5,5,90,  3,'Лучший предшественник для структуры почвы.'),
 ((SELECT id FROM plant_families WHERE name='Капустные'),    'Горчица белая',  'Sinapis alba',               'cover_crop', 'full_sun','low',   5.5,7.5,5,45,  3,'Быстрая, подавляет слизней.');

-- ----------------------------------------------------------------------------
-- Сорта (справочные)
-- ----------------------------------------------------------------------------
INSERT INTO plant_varieties (plant_id, name, ripening_days, description) VALUES
 ((SELECT id FROM plants WHERE name='Томат'),      'Бычье сердце', 110,'Крупные плоды, сладкий вкус; не транспортабельный.'),
 ((SELECT id FROM plants WHERE name='Томат'),      'Чёрный принц', 112,'Тёмные плоды, высокая урожайность.'),
 ((SELECT id FROM plants WHERE name='Томат'),      'Сан-Марцано',  115,'Индустриальный тип для соусов; низкая вода в мякоти.'),
 ((SELECT id FROM plants WHERE name='Огурец'),     'Мунц',          45, 'Партенокарпический, для открытого грунта.'),
 ((SELECT id FROM plants WHERE name='Огурец'),     'Кураж',         48, 'Ранний, завязь без опыления.'),
 ((SELECT id FROM plants WHERE name='Земляника'),  'Альбион',       90, 'Ремонтант: плодоносит дважды за сезон.'),
 ((SELECT id FROM plants WHERE name='Земляника'),  'Хоней',         85, 'Десертный вкус, чувствителен к возвратным заморозкам.'),
 ((SELECT id FROM plants WHERE name='Перец'),      'Торпедо',       112,'Сладкий, конусовидный; универсальный.');

-- ----------------------------------------------------------------------------
-- Вредители и болезни + связь с культурами
-- ----------------------------------------------------------------------------
INSERT INTO threats (kind, name, description, control) VALUES
 ('insect','Колорадский жук','Опасен личинки и имаго; съедает листву за сезон.','Сбор вручную, клумба бархатцев рядом, ловушки, Mulch-полосы.'),
 ('insect','Тля','Колонии на побегах;媒介 вирусных болезней.','Боярышник/одуванчик-приманки, ladybugs, мыльный раствор.'),
 ('animal','Слизни','Ночные повреждения у roots и young plants.','Пивные ловушки, dry-барьер ( зола, скорлупа), перекопка края грядки.'),
 ('disease','Фитофтороз','Грибное заболевание паслёновых; вспышка в прохладную влажную погоду.','Прореживание, полив под корень, нижние листья, устойчивые сорта.'),
 ('disease','Мучнистая роса','Белый налёт на листьях; сухо-теплая погода.','Проветривание теплицы, удаление поражённых листьев, сыворотка 1:9.');

INSERT INTO plant_threats (plant_id, threat_id, susceptibility) VALUES
 ((SELECT id FROM plants WHERE name='Томат'),     (SELECT id FROM threats WHERE name='Фитофтороз'),      3),
 ((SELECT id FROM plants WHERE name='Томат'),     (SELECT id FROM threats WHERE name='Тля'),              2),
 ((SELECT id FROM plants WHERE name='Томат'),     (SELECT id FROM threats WHERE name='Слизни'),           1),
 ((SELECT id FROM plants WHERE name='Картофель'), (SELECT id FROM threats WHERE name='Фитофтороз'),       3),
 ((SELECT id FROM plants WHERE name='Картофель'), (SELECT id FROM threats WHERE name='Колорадский жук'),  3),
 ((SELECT id FROM plants WHERE name='Огурец'),    (SELECT id FROM threats WHERE name='Мучнистая роса'),   2),
 ((SELECT id FROM plants WHERE name='Огурец'),    (SELECT id FROM threats WHERE name='Тля'),              1),
 ((SELECT id FROM plants WHERE name='Капуста'),   (SELECT id FROM threats WHERE name='Слизни'),           2),
 ((SELECT id FROM plants WHERE name='Земляника'), (SELECT id FROM threats WHERE name='Тля'),              2),
 ((SELECT id FROM plants WHERE name='Перец'),     (SELECT id FROM threats WHERE name='Тля'),              2);

-- ----------------------------------------------------------------------------
-- Шаблоны задач (региональный календарь): абсолютные окна + относительные
-- ----------------------------------------------------------------------------
INSERT INTO task_templates (plant_id, work, title, start_month, end_month, event, days_from_event, priority) VALUES
 ((SELECT id FROM plants WHERE name='Томат'),     'sowing',    'Посев томатов на рассаду',                    2, 3,  NULL, NULL, 1),
 ((SELECT id FROM plants WHERE name='Томат'),     'transplant','Закаливание рассады',                          5, 6,  'transplant', -10, 2),
 ((SELECT id FROM plants WHERE name='Томат'),     'transplant','Высадка томатов в грунт',                      5, 6,  'transplant', 0,   1),
 ((SELECT id FROM plants WHERE name='Томат'),     'feeding',   'Первая подкормка после высадки',               6, 7,  'transplant', 14,  2),
 ((SELECT id FROM plants WHERE name='Томат'),     'watering',  'Полив томатов',                                6, 8,  NULL, NULL, 2),
 ((SELECT id FROM plants WHERE name='Томат'),     'harvest',   'Сбор урожая томатов',                          7, 9,  NULL, NULL, 2),
 ((SELECT id FROM plants WHERE name='Огурец'),    'sowing',    'Посев огурца на рассаду',                      3, 4,  NULL, NULL, 2),
 ((SELECT id FROM plants WHERE name='Огурец'),    'watering',  'Полив огурцов',                                6, 8,  NULL, NULL, 1),
 ((SELECT id FROM plants WHERE name='Огурец'),    'pruning',   'Подвязка и формировка огурцов',                6, 7,  NULL, NULL, 2),
 ((SELECT id FROM plants WHERE name='Картофель'), 'sowing',    'Посев картофеля',                              4, 5,  NULL, NULL, 1),
 ((SELECT id FROM plants WHERE name='Картофель'), 'hilling',   'Окучивание картофеля',                         6, 7,  NULL, NULL, 2),
 ((SELECT id FROM plants WHERE name='Земляника'), 'watering',  'Полив земляники',                              4, 9,  NULL, NULL, 1),
 ((SELECT id FROM plants WHERE name='Земляника'), 'feeding',   'Подкормка после плодоношения',                 6, 7,  NULL, NULL, 2),
 ((SELECT id FROM plants WHERE name='Земляника'), 'pruning',   'Обрезка усов',                                 7, 8,  NULL, NULL, 3),
 ((SELECT id FROM plants WHERE name='Малина'),    'pruning',   'Вырезка отплодоносивших побегов',              3, 4,  NULL, NULL, 2);

-- ----------------------------------------------------------------------------
-- Категории базы знаний и статьи
-- ----------------------------------------------------------------------------
INSERT INTO article_categories (name, slug, icon, sort_order) VALUES
 ('Агротехника','agrotehnika','🌱',1), ('Обрезка','obrezka','✂️',2),
 ('Работы по сезонам','sezony','🗓️',3), ('Почва и кислотность','pochva','🪨',4),
 ('Питание растений','pitanie','🧪',5), ('Совместимость удобрений','sovmestimost','⚗️',6),
 ('Сидераты','sideraty','🍀',7),       ('Компостирование','kompost','🗑️',8),
 ('Меры и объёмы','mery','⚖️',9),      ('Защита растений','zashchita','🛡️',10),
 ('Вредители и болезни','vrediteli','🐛',11), ('Календарь садовода','kalendar','📅',12);

INSERT INTO articles (category_id, title, slug, excerpt, body_md, status, published_at) VALUES
 ((SELECT id FROM article_categories WHERE slug='agrotehnika'),
  'Высадка рассады: сроки и правила', 'vyсадка-rassady',
  'Когда и как правильно высаживать рассаду в грунт.',
  E'## Общие правила\n\n- Паслёновые — когда минуемая ночь теплее +10 °C.\n- Тыквенные — +15 °C и выше.\n- Закалка: 7–10 дней на улице перед высадкой.\n\n## Пошагово\n\n1. Полить земля в комьях за день.\n2. Высаживать с «горкой» корня уFast-growing культур.\n3. Тень на 2–3 дня, притенение.\n4. Полив под корень, затем мульча.',
  'published', now() - interval '30 days'),
 ((SELECT id FROM article_categories WHERE slug='zashchita'),
  'Фитофтороз томата: профилактика и меры', 'fitoftoroz-tomata',
  'Главная болезнь паслёновых в влажное лето.',
  E'## Почему возникает\n\nПрохлада (+10…+15 °C) и влажная листва — идеальные условия.\n\n## Профилактика\n\n- Полив под корень, не по листьям.\n- Удаление нижних листьев до первого соцветия.\n- Прореживание и проветривание теплицы.\n- Устойчивые сорта в приоритете.\n\n## Меры\n\n- Снять поражённые листья, не класть в компост.\n- Обработка по инструкции препарата (см. срок ожидания на культуре!).',
  'published', now() - interval '21 days'),
 ((SELECT id FROM article_categories WHERE slug='kompost'),
  'Компост: что класть, что нельзя', 'kompost-chto-clad',
  'Зелёное, коричневое, запрещённый список.',
  E'## Слоёный рецепт\n\n4 части «коричневого» (солома, листья, картон) на 1 часть «зелёного» (трава, очистки).\n\n## Можно\n\nОвощные очистки, сорняки без семян, кофейная гуща, зола (немного).\n\n## Нельзя\n\nМясорастительные отходы bệnhные, корни пырея, сорняки с семенами, мясо-костные (отдельно — компостер).\n\n## Признаки зрелости\n\nТёмный рыхлый запах леса, температура внутри не греется.',
  'published', now() - interval '14 days'),
 ((SELECT id FROM article_categories WHERE slug='pochva'),
  'pH почвы: как измерить и исправить', 'ph-pochvy',
  'Кислотность, измерение, раскисление.',
  E'## Что важно\n\nБольшинство культур предпочитает pH 6.0–7.0; при закислении усвояемость падает.\n\n## Измерение\n\n- Лабораторный анализ — точно.\n- Тест-полоски/электронный pH-метр — пригодно для оценки.\n\n## Раскисление\n\nИзвесть-пузырька: ~300 г/м² при pH 5.0 (песчаная), ~500 г/м² (суглинок). Вносить autumn, под предшественник.',
  'published', now() - interval '10 days'),
 ((SELECT id FROM article_categories WHERE slug='sideraty'),
  'Сидераты: когда сеять и как заделывать', 'sideraty-kda',
  'После predecessors: фацелия, вика, рожь, горчица.',
  E'## Что сеять\n\n- После урожая томатов/огурцов — фацелия + вика (азот).\n- Под каблуки/structure — рожь озимая.\n-Against слизней — горчица.\n\n## Сроки\n\nЗаделка в фазе бутонизации-цветения. Не давать одревеснеть.\n\n## Заделка\n\nСкашивание + культиватор на 10–15 см или просто прижимание валиком; 2–3 недели на разложение.',
  'published', now() - interval '5 days');

-- ----------------------------------------------------------------------------
-- Удобрения и совместимость
-- ----------------------------------------------------------------------------
INSERT INTO fertilizers (name, type, n_pct, p_pct, k_pct, form) VALUES
 ('Аммиачная селитра','mineral',34,0,0,'гранулы'),
 ('Мочевина','mineral',46,0,0,'гранулы'),
 ('Суперфосфат','mineral',0,20,0,'гранулы'),
 ('Хлористый калий','mineral',0,0,60,'гранулы'),
 ('Нитроаммофоска','complex',16,16,16,'гранулы'),
 ('Куриный помёт','organic',3,2,2,'гранулы/перепревший'),
 ('Зола древесная','mineral',0,2,10,'порошок');

INSERT INTO fertilizer_compatibility (fertilizer_a, fertilizer_b, compatible, note) VALUES
 ((SELECT id FROM fertilizers WHERE name='Мочевина'),          (SELECT id FROM fertilizers WHERE name='Зола древесная'),       false,'Щёлочная среда — потери азота. Разносить на 5–7 дней.'),
 ((SELECT id FROM fertilizers WHERE name='Аммиачная селитра'), (SELECT id FROM fertilizers WHERE name='Зола древесная'),       false,'Потери азота при смешивании. Разносить по времени.'),
 ((SELECT id FROM fertilizers WHERE name='Суперфосфат'),       (SELECT id FROM fertilizers WHERE name='Зола древесная'),       true, 'Улучшает доступность фосфора.'),
 ((SELECT id FROM fertilizers WHERE name='Мочевина'),          (SELECT id FROM fertilizers WHERE name='Нитроаммофоска'),       true, 'Совместимы в сухих смесях.'),
 ((SELECT id FROM fertilizers WHERE name='Суперфосфат'),       (SELECT id FROM fertilizers WHERE name='Куриный помёт'),        true, 'Классическая пара для осенней перекопки.'),
 ((SELECT id FROM fertilizers WHERE name='Куриный помёт'),     (SELECT id FROM fertilizers WHERE name='Зола древесная'),       false,'Аммиачные потери. Разносить по времени.');

-- ----------------------------------------------------------------------------
-- Темы сообщества
-- ----------------------------------------------------------------------------
INSERT INTO post_topics (name, slug, icon, sort_order) VALUES
 ('Овощи','ovoshchi','🥒',1), ('Ягоды','yagody','🍓',2),
 ('Цветы и декор','cvety','💐',3), ('Теплицы','teplitsy','🏠',4),
 ('Плодовые деревья','plodovye','🌳',5), ('Компост и почва','kompost','🗑️',6),
 ('Вредители и болезни','vrediteli','🐛',7), ('Семена и рассада','rassada','🌱',8);

COMMIT;
