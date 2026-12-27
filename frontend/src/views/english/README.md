# Учебник английского (админка)

Раздел владельца на `admin.<домен>/english`: уроки, карточки, практика, слух и речь по
Friends Starter (SB + WB). Спека — `docs/superpowers/specs/2026-10-21-english-course-design.md`.

Раздел изолирован: весь код — этот каталог и `backend/src/english/`. Продукт от него не зависит.

## Где что

- `content/` — материал: `course.ts` (разделы и страницы книг), `units/b1.ts`…`b8.ts` (слова,
  уроки, упражнения по блокам книги), `vocab/` (общий словарь: NGSL 1.2 — New General Service
  List, CC BY-SA 4.0, переводы и примеры свои, `v5` — разговорное дополнение), `themes.ts`
  (темы словаря), тесты целостности.
- `model/` — чистая логика с тестами: проверка ответов, интервалы карточек, колода, курс,
  выравнивание диктанта, озвучка.
- `InsightsPage.tsx` + `model/insights.ts` — «Разбор» (`/english/insights`, ссылка с «Сегодня»):
  анализ всего состояния по правилам — покрытие частотного словаря, баланс занятий за 14 дней,
  точность по видам заданий, слабые уроки, трудные слова, советы и подборка недостающих слов
  (кнопка создаёт свою тему с ними одним `POST themes` с `cards`). Своих таблиц и внешних
  сервисов нет; пороги — константы в `model/insights.ts`.
- `game/` — игра «Mind the Gap» (`/english/game`, спека
  `docs/superpowers/specs/2026-11-04-english-game-design.md`): рогалик по линии метро — бои на
  словах (очередь карточек; интервал продлевает только вспоминание), сцены-диалоги, хранитель на
  упражнениях курса. Движок — чистые функции `game/model/`, данные — `game/content/`, законченные
  забеги — таблица `english_runs`, забег в процессе — `localStorage`.
- `hold/` — вторая игра «Ashen Hold» (`/english/hold`, спека
  `docs/superpowers/specs/2026-11-04-ashen-hold-design.md`): выживание отряда, приказы фразами по-английски.
  Игра — в `localStorage`; иконки game-icons.net (CC BY 3.0, подпись на экране), шрифты — `hold/fonts/`.
- `mental-math/` — простой тренажёр умножения для дилера (`/english/mental-math`):
  два режима — смешанные коэффициенты русского покера и Ultimate Poker, а также умножение
  фишек. Уровень ставки переключается единственным выбранным
  checkbox: 10–100, 50–200 или 100–300. В режиме фишек ставка показывается компонентом
  покерных фишек стопками до четырёх, ответ можно вводить числом или выкладывать фишками. Отдельная галочка
  включает blackjack-фокус: ровно 70% заданий имеют ×1,5, остальные берутся из обычного пула
  выбранного режима. Верный ответ сразу открывает следующий пример, время решения измеряется
  в фоне. Статистика по режиму и уровню хранит решённые задачи, точность, ошибки и время;
  адаптация снижает влияние очень долгих ответов, чаще возвращает проблемные пары через паузу
  и постепенно сокращает частоту освоенных коэффициентов. Источники выплат —
  `dealer/practice/rules.js`, `russian-poker/multiplier-model.ts` и `russian-poker/otium.ts`;
  генерация и аналитика — `mental-math/model.ts`.
  Миграций и новых API нет.
- `dealer-simulator/` — отдельный симулятор дилера на одной странице
  (`/english/dealer-simulator`) с переключением между Русским покером и Ultimate Poker.
  Сначала показывает ставки фишками без подписанных сумм; кнопка обновляет ставки случайно.
  Затем одной кнопкой раздаёт карты и комбинации: в Русском покере карты соответствуют случайной
  комбинации, а в Ultimate она определяется по руке игрока и общим картам. В Русском покере у
  каждого игрока при раздаче автоматически добавляется карта или случайно заменяются карты.
  Ставки видны только фишками;
  комбинация, коэффициент, выигрыш и бонус вводятся вручную и сверяются общей кнопкой по таблицам выплат.
- `api/hooks.ts` — запросы к `/api/admin/english/*`.
- `*Page.tsx`, `Layout.tsx`, `components/`, `english.css` — страницы и стили. На телефоне
  раздел — приложение: страницы — бургером справа в общей шапке админки (портал в `#adm-m-slot`), низ экрана —
  навигация игры (у Ashen Hold — Camp / Lands / Build), манифест для главного
  экрана — `frontend/public/assets/english/`.
- `tools/` — озвучка: `export-texts.ts` выгружает все фразы, `audio.py` озвучивает их
  нейросетевым голосом Kokoro (Apache-2.0, голос `af_heart` — выбран владельцем по образцам).

## Озвучка

Фразы материала звучат записями (`model/audio.ts`: файл `<хэш текста>.mp3`), свои слова и
всё без записи — лучшим голосом браузера. Записи в git не лежат (десятки МБ):

1. `cd frontend && npx vite-node --config vitest.config.ts src/views/english/tools/export-texts.ts texts.json`
2. `python -I src/views/english/tools/audio.py texts.json public/assets/english-audio/af_heart` —
   озвучивает только новые фразы; модель — каталог kokoro (см. docstring скрипта). Каталог
   назван голосом (`VOICE` в `model/audio.ts`): другой голос — другой каталог и `VOICE`.
3. На сервер: каталог голоса — в `/opt/english-audio/<голос>/` (например,
   `tar czf - -C public/assets/english-audio/af_heart . | ssh … 'tar xzf - -C /opt/english-audio/af_heart'`);
   nginx поддомена отдаёт `/opt/english-audio/` как `/assets/english-audio/` (`location` в
   `/etc/nginx/conf.d/virex-admin.conf`). Без этого шага на проде звучит голос браузера.

Подсказки дилера используют отдельный пакет записей того же Kokoro `af_heart`.
После изменения голосовых реплик или диапазона ставок выгрузи каталог через
`tools/export-dealer-texts.ts`, передай его в `tools/audio.py` с `--voice af_heart`
и собери пакет через `tools/pack-dealer-audio.py`. Индекс лежит в `dealer/audio-index.json`,
пакет — в `public/assets/english-dealer-audio/af_heart`. Оба файла выкладываются вместе с кодом.

## Точки подключения

1. `backend/src/app.module.ts` — `EnglishModule` в `imports`.
2. `frontend/src/app/(internal)/AdminChrome.tsx` — пункт `english` в `ITEMS` (слот `#adm-m-slot` в шапке
   телефона общий — его можно оставить); ключ
   `adminShell.english` в `frontend/src/shared/i18n/messages/{ru,en}.json`.
3. `frontend/src/app/admin/(in)/english/` — файлы маршрутов (реэкспорт отсюда).
4. `backend/prisma/schema.prisma` — блок между метками `═══ english ═══` и `═══ /english ═══`.
5. `frontend/public/assets/english/` (манифест и иконки), строка `english-audio` в корневом
   `.gitignore`, на сервере — `/opt/english-audio/` и её `location` в nginx.

## Снести

1. Удалить `frontend/src/views/english/`, `frontend/src/app/admin/(in)/english/`,
   `backend/src/english/`, `frontend/public/assets/english/`.
2. Убрать точки подключения 1, 2, блок схемы (4) и строку `.gitignore` (5).
3. На базе: `npx prisma db push --accept-data-loss` или
   `DROP TABLE english_cards, english_words, english_lessons, english_answers, english_days, english_theme_words, english_themes, english_runs;`
4. На сервере: `rm -r /opt/english-audio` и её `location` из nginx.

## Перенести в другой проект

Скопировать оба каталога. Бэкенду нужны `PrismaService`, `JwtAuthGuard` и guard владельца
(`AdminGuard`) — заменить на свои. Фронту — `apiJson` (`shared/api/http`), примитивы
`shared/ui` (`Button`, `Input`, `Seg`, `PageHead`, `EmptyState`, `ErrorNote`, `Skeleton`,
`Wrap`), `usePersistentValue` и `adminPath`.
