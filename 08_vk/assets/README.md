# Ассеты для кабинета VK Mini Apps

> Снято 16 декабря 2026 с прототипа `03_prototype/index.html` (демо-дата —
> 13 июня 2026). Все изображения — PNG, без личных данных.

## Что внутри

| Файл | Размер | Куда в кабинете |
|---|---|---|
| `icons/icon-576.png` | 576 × 576 | **Универсальная иконка** (обязательно) |
| `icons/icon-278.png` | 278 × 278 | Иконка каталога и сниппетов |
| `icons/icon-150.png` | 150 × 150 | Маленькая иконка / экран запуска |
| `icons/favicon-32.png` | 32 × 32, 1.1 КБ | Favicon (вручную, ≤ 50 КБ) |
| `screenshots/01-home.png` | 600 × 1200 | Главная |
| `screenshots/02-plot.png` | 600 × 1200 | Участок |
| `screenshots/03-journal.png` | 600 × 1200 | Дневник |
| `screenshots/04-plants.png` | 600 × 1200 | Растения и сорта |
| `screenshots/05-calendar.png` | 600 × 1200 | Календарь + работы месяца |
| `screenshots/06-consent.png` | 600 × 1200 | Экран согласия с документами (п. 1.1.4) |
| `snippet-1120x630.png` | 1120 × 630 | Большой сниппет для сообщений |

Скриншоты — **портретные, все 600 × 1200**: VK требует одну ориентацию
для всего набора. Пять кадров покрывают все вкладки приложения, шестой
показывает модератору экран согласия с пользовательским соглашением
и политикой конфиденциальности.

## Как переснять скриншоты

В прототипе уже есть режим `?embed=1` (приложение на весь экран) и
`?tab=home|plot|journal|plants|cal` (открыть нужную вкладку). Онбординг
для чистых кадров гасится заранее через `localStorage`.

1. Скопировать обёртку в корень прототипа:

   ```bash
   cp 08_vk/assets/capture/vk-shot.html 03_prototype/_vk_shot.html
   ```

2. Поднять статический сервер:

   ```bash
   cd 03_prototype && python3 -m http.server 8099
   ```

3. Снять пять экранов и отдельный кадр согласия headless Chrome:

   ```bash
   CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
   for t in home plot journal plants cal; do
     "$CHROME" --headless=new --disable-gpu --hide-scrollbars \
       --window-size=600,1200 --virtual-time-budget=5000 \
       --screenshot="/tmp/vk_$t.png" \
       "http://127.0.0.1:8099/_vk_shot.html?tab=$t"
   done
   "$CHROME" --headless=new --disable-gpu --hide-scrollbars \
     --window-size=600,1200 --virtual-time-budget=5000 \
     --screenshot="/tmp/vk_consent.png" \
     "http://127.0.0.1:8099/_vk_shot.html?consent=1"
   ```

4. Удалить обёртку из прототипа:

   ```bash
   rm 03_prototype/_vk_shot.html
   ```

Обёртка задаёт `localStorage.gd_state_v1 = {v:1,s:{obSeen:true}}` и
`gd_consent_v1` до загрузки `index.html`, поэтому приветственный онбординг
и экран согласия не попадают в кадры вкладок. Для кадра согласия параметр
`?consent=1` удаляет `gd_consent_v1` и принудительно открывает экран.
Сам прототип при этом не меняется.

## Иконки

Иконки получены из `03_prototype/icon-512.png` ресайзом Lanczos через
`sips`:

```bash
sips -z 576 576 03_prototype/icon-512.png --out 08_vk/assets/icons/icon-576.png
sips -z 278 278 03_prototype/icon-512.png --out 08_vk/assets/icons/icon-278.png
sips -z 150 150 03_prototype/icon-512.png --out 08_vk/assets/icons/icon-150.png
sips -z 32  32  03_prototype/icon-512.png --out 08_vk/assets/icons/favicon-32.png
```

Если появится векторный логотип, лучше пересобрать 576 × 576 из него, а
остальные размеры получить ресайзом.

## Сниппет

`snippet-1120x630.png` собран из иконки и скриншота главной: кремовый фон,
название, подзаголовок и три преимущества. Это не обязательный файл для
запуска, но он используется в сниппетах сообщений и выглядит аккуратнее
автоматического.

## Проверка перед загрузкой

- [ ] Все шесть скриншотов — 600 × 1200, одна ориентация.
- [ ] На кадрах нет тестовых имён, телефонов, почт и путей.
- [ ] Иконка 576 × 576 читается в маленьком размере.
- [ ] Favicon ≤ 50 КБ.
- [ ] После смены демо-даты или данных скриншоты пересняты.
