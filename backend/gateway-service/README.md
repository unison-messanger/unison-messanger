# Gateway

NestJS HTTP gateway для сервисов Unison. Swagger доступен по `/docs`,
спецификация OpenAPI — по `/openapi.yaml`.

Локальный адрес API и Swagger — `http://localhost:4000`.
Gateway по умолчанию слушает `127.0.0.1:4000` (`HTTP_BIND_ADDRESS` и `HTTP_PORT`).
Адреса остальных сервисов описаны в [backend/README.md](../README.md).

## Установка и запуск

Gateway использует локальный пакет `@unison-messanger/contracts` из
`../contracts`, чтобы `.proto` и SDK соответствовали Go-сервисам этого checkout.
Перед установкой gateway нужно собрать контракты. Из корня репозитория:

```sh
yarn --cwd backend/contracts install --frozen-lockfile
yarn --cwd backend/contracts build
yarn --cwd backend/gateway-service install --frozen-lockfile
cp backend/gateway-service/.env.example backend/gateway-service/.env
yarn --cwd backend/gateway-service start:dev
```

После изменения контрактов повторите их сборку и выполните
`yarn --cwd backend/gateway-service install --force`, чтобы обновить локальную
копию пакета. Не требуется публиковать npm-пакет для разработки в монорепозитории.

Для работы HTTP API запустите соответствующие сервисы и инфраструктуру.
Подготовка базы, миграции и seed для LC описаны в
[`layout-constructor/README.md`](../layout-constructor/README.md).
Общий `yarn --cwd backend start` уже включает LC и gateway.

## Профили пользователей

Gateway передаёт запросы к профилям, настройкам и аватарам через
`USERS_GRPC_URL` (`localhost:50052` в примере `.env`). Для `POST /users/me`
и `POST /users/me/avatars` gateway пересылает поле multipart `file` в gRPC.
Максимальный размер файла — 32 МиБ. Поддерживаются JPEG, PNG, WebP и GIF.

`GET /users/me/settings` возвращает настройки текущего пользователя.
`PATCH /users/me/settings` принимает JSON с полями `localeLanguage`, `theme`,
`chatTheme`, `phone`, `lastSeen`, `profilePhotos`, `fontSize`,
`personalColorsProfile` и `personalColorsName`. Поля, пропущенные в запросе,
сохраняют прежние значения. Оба маршрута требуют access-токен.

## Layout constructor

| Переменная | По умолчанию | Назначение |
| --- | --- | --- |
| `LAYOUT_GRPC_URL` | `127.0.0.1:50053` | Адрес `layout.v1.LayoutService`. |
| `LAYOUT_GRPC_TIMEOUT_MS` | `3000` | Положительное целое число: максимальное время ожидания LC в миллисекундах. |

При таймауте gateway отменяет gRPC-вызов и возвращает HTTP 504.
Соединение использует тот же внутренний gRPC-транспорт без TLS, что auth и users.

`AppModule` подключает `LayoutModule` напрямую. `LayoutController` принимает
HTTP-запросы и вызывает gRPC-клиент LC; отдельного BDUI-модуля и промежуточного
сервиса в gateway нет. Префикс `/bdui` сохранен как существующий публичный URL API,
включая `bottom-sheet`, который использует текущий фронтенд.

### HTTP API

Маршруты доступны без access-токена: layout содержит только данные представления,
а правила авторизации остаются в существующих API и компонентах.

| Маршрут | Ответ |
| --- | --- |
| `GET /bdui/layout/auth` | `schemaVersion`, `revision`, фактическая `locale` и `auth`. |
| `GET /bdui/layout/auth-step?type=phone\|otp` | `type`, метаданные публикации, заголовок страницы, бренд, сообщения и данные выбранного этапа. Для `phone` это `phone` и `countrySelect`, для `otp` — `code`. |
| `GET /bdui/layout/home` | `schemaVersion`, `revision`, фактическая `locale` и `home`. |
| `GET /bdui/bottom-sheet` | Существующий формат `{ items: [{ image, label, link }] }`, полученный из `home.bottomNavigation.items`. |

Все маршруты принимают query-параметры `locale` (строка, по умолчанию `ru`)
и `schemaVersion` (только `1`, по умолчанию `1`). Для `auth-step` также обязателен
`type` со значением `phone` или `otp`. Ошибки в параметрах возвращают 400 до
обращения к LC. Нормализацию языка и fallback на `ru`
выполняет LC; gateway возвращает фактическую локаль публикации.

```sh
curl 'http://localhost:4000/bdui/layout/auth?locale=en-US&schemaVersion=1'
curl 'http://localhost:4000/bdui/layout/auth-step?type=otp&locale=en'
curl 'http://localhost:4000/bdui/layout/home'
curl 'http://localhost:4000/bdui/bottom-sheet?locale=en'
```

Поля `/bdui/layout/auth` и `/bdui/layout/home` совпадают с camelCase-моделью
[`GetLayoutResponse`](../contracts/proto/layout/v1/layout.proto): ровно одна ветка
`auth` или `home`, без обертки `content`. Вложенные модели описаны в OpenAPI.
`revision` — непрозрачный идентификатор публикации.

`bottom-sheet` сохраняет форму ответа для текущего фронтенда, порядок и состав
опубликованной навигации, подписи, цвета и публичные URL. Gateway не подменяет
ошибки LC статическими данными и не кеширует ответы: следующая загрузка читает
текущую публикацию.

Ошибки LC отображаются через общий gRPC HTTP filter: 400 — неверный запрос,
404 — публикация отсутствует, 500 — ошибка чтения или поврежденная публикация,
503 — сервис или хранилище недоступны, 504 — истекло время ожидания.
Несовпадение метаданных или ветки ответа, отсутствие необходимой навигации
или данных этапа приводят к 502.

## Переводы

Маршруты `GET /tanker/locales` и `GET /tanker/translations/:namespace/:locale`
доступны до входа в аккаунт. Параметр `key` позволяет получить один перевод.
Gateway обращается к `TANKER_HTTP_URL` (по умолчанию `http://127.0.0.1:8084`).
Форматы ответов и каталогов описаны в [tanker-service/README.md](../tanker-service/README.md).

## Проверки

```sh
yarn --cwd backend/gateway-service build
yarn --cwd backend/gateway-service test --runInBand
```

Интеграционные тесты запускают gRPC-сервер на свободном loopback-порту и
проверяют реальные HTTP-запросы через LayoutModule, protobuf-сериализацию,
параметры, совместимость `bottom-sheet`, ошибки, таймаут с отменой вызова и OpenAPI.
PostgreSQL и Redis для этих тестов не требуются.
