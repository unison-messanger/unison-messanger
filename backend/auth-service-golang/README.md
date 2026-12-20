# Auth service (Go)

gRPC-сервис `auth.v1.AuthService` поддерживает вход по SMS, TOTP, восстановление
одноразовыми кодами, обновление токенов и завершение сеансов. Использует общие
protobuf-контракты, таблицу `accounts`, Redis blacklist и очередь уведомлений.

## Запуск

Нужны Go 1.25+, PostgreSQL, Redis 6.2+ и RabbitMQ. Зависимости для локальной
разработки описаны в `../docker/docker-compose.yaml`.

```sh
cd backend/auth-service-golang
cp .env.example .env # Если .env ещё нет
# Создайте БД из DATABASE_NAME (или POSTGRES_URI), если её ещё нет.
make migrate
make start
```

`make migrate` применяет встроенные SQL-миграции в транзакции с блокировкой
конкурентных запусков. Команда создаёт таблицу `accounts` в пустой БД и сохраняет
существующую таблицу Prisma, её строки, ID и индексы. Версии записываются в
`auth_schema_migrations`. Саму базу данных команда не создаёт. При обычном
старте схема не изменяется. Для миграций нужны только настройки PostgreSQL.

`make build` собирает `bin/server`; `make start` запускает его. Сервер слушает
`GRPC_HOST:GRPC_PORT` (по умолчанию `localhost:50051`), включает reflection.
Из каталога `backend` можно запустить сервис через `yarn start:auth:go` или весь
проект с Go auth через `yarn start:go-auth`. Последняя команда выбирает Go auth
вместо Nest auth; оба используют один порт.

## Настройки

Локальный `.env` необязателен и не заменяет значения окружения процесса.
Имена настроек совпадают с Nest auth:

| Настройки | Назначение и значения по умолчанию |
| --- | --- |
| `DATABASE_USER`, `DATABASE_PASSWORD` | Пользователь `postgres`, пароль пустой |
| `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME` | `localhost`, `5433`, `unison_messanger_auth` |
| `POSTGRES_URI` | Если задан, имеет приоритет над всеми `DATABASE_*`; поддерживает параметры подключения, например `sslmode` |
| `REDIS_USER`, `REDIS_PASSWORD` | По умолчанию пустые |
| `REDIS_HOST`, `REDIS_PORT` | `localhost`, `6379` |
| `REDIS_DB` | Индекс базы Redis для OTP и отозванных токенов, по умолчанию `0` |
| `GRPC_HOST`, `GRPC_PORT` | `localhost`, `50051` |
| `RMQ_URL`, `RMQ_QUEUE` | `amqp://guest:guest@localhost:5672`, `notifications_queue` |
| `JWT_SECRET` | Обязателен, должен совпадать с gateway и остальными сервисами |
| `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | `15m`, `7d`; поддерживаются Go durations и дни, например `1.5d` |

Явно пустые обязательные значения, неверные URL, порты вне `1..65535` и сроки
JWT меньше секунды останавливают запуск с ошибкой. Поддерживаются IPv6-адреса.
В отличие от Nest runtime, Go использует `POSTGRES_URI`, когда он задан:
при изменении отдельных `DATABASE_*` обновите или удалите URI из `.env`.

## Запросы

В Postman создайте gRPC request на `localhost:50051`, загрузите методы через
server reflection и выберите `auth.v1.AuthService`. Через установленный `grpcurl`:

```sh
grpcurl -plaintext -d '{"region":"RU","phone":"+79990000000"}' \
  localhost:50051 auth.v1.AuthService/SendOtp

# Замените code на полученный шестизначный код.
grpcurl -plaintext -d '{"phone":"+79990000000","code":"012345"}' \
  localhost:50051 auth.v1.AuthService/VerifyOtp

grpcurl -plaintext -d '{"refreshToken":"<refreshToken из VerifyOtp>"}' \
  localhost:50051 auth.v1.AuthService/Refresh

# После Refresh используйте новую пару токенов.
grpcurl -plaintext -d '{"accessToken":"<accessToken>","refreshToken":"<refreshToken>"}' \
  localhost:50051 auth.v1.AuthService/Logout
```

`SendOtp` создаёт аккаунт при первом обращении и публикует событие
`auth.otp.requested`. Для получения кода запустите `notification-service`: его
текущая DEV-реализация выводит `[DEV] OTP for <phone>: <code>` в свой лог.
В режиме production сервис уведомлений отправляет код через SMS-провайдер. Без потребителя событие останется
в очереди.

## Двухфакторная аутентификация и сеансы

В настройках безопасности пользователь может подключить приложение TOTP и
получить восемь одноразовых кодов восстановления. Код из приложения действует
30 секунд. Сервер принимает соседние временные интервалы и отклоняет повторное
использование кода. Миграция хранит зашифрованный секрет TOTP и контрольные суммы
кодов восстановления. Сохраните прежнее значение `JWT_SECRET` при восстановлении
базы из резервной копии, чтобы восстановить доступ к секретам TOTP.

Если двухфакторная защита включена, первый успешный `VerifyOtp` возвращает
`secondFactorChallenge`. В течение пяти минут передайте его как `challenge`
в повторный `VerifyOtp` вместе с `secondFactorCode`. Сервер выдаёт токены
после проверки второго фактора. Один запрос допускает до пяти попыток.

`GET /auth/security/sessions` возвращает действующие сеансы владельца аккаунта.
`DELETE /auth/security/sessions/:sessionId` отзывает выбранный сеанс. Access
и refresh токены этого сеанса теряют доступ, а проверка WebSocket выполняется
при чтении и отправке событий. Ключи шифрования устройств отзываются отдельно
через chat-service.

OTP действует 5 минут, повторная отправка разрешена через 60 секунд.
После 5 неверных попыток код удаляется; успешная проверка тоже удаляет его.
`VerifyOtp` подтверждает телефон и выдаёт access/refresh JWT после прохождения всех включённых проверок.
`Refresh` возвращает новую пару и атомарно отзывает использованный refresh;
при конкурентных запросах успешен только один. `Logout` пытается отозвать оба
токена даже при частичном сбое; повторный выход, отсутствующие, неверные и
истёкшие токены допустимы.

Для HTTP gateway задайте `AUTH_GRPC_URL=localhost:50051`. Доступны
`POST /auth/otp/send`, `POST /auth/otp/verify`, `POST /auth/refresh` и
`POST /auth/logout`. Gateway сохраняет refresh в HttpOnly cookie; gRPC возвращает
оба токена в теле.

Неверные параметры возвращают `InvalidArgument`; неправильные/истёкшие коды,
отсутствующий или неверный refresh — `Unauthenticated`; cooldown —
`ResourceExhausted` с оставшимся числом секунд и gRPC `RetryInfo`.
Внутренние ошибки возвращают `Internal` без SQL и внутренних подробностей.
Телефон передаётся в международном формате `+<цифры>`, регион — две латинские
буквы. Проверка страны и региональных правил номера выполняется на gateway.

## Структура

Организация повторяет Nest auth-service с отдельными модулями и инфраструктурой:

```text
cmd/server/                 вход в приложение, сигналы завершения
cmd/migrate/                явный запуск SQL-миграций
internal/app/               сборка зависимостей и жизненный цикл
internal/config/            загрузка и проверка окружения
internal/domain/            Account и общие ошибки
internal/modules/auth/      Controller, Service, порты, TokenBlacklist
internal/modules/otp/       OTP Service, cooldown и атомарная проверка
internal/modules/jwt/       выпуск и проверка JWT
internal/infrastructure/
  grpc/                     gRPC server и reflection
  postgres/                 пул, AccountRepository и SQL-миграции
  redis/                    подключение к Redis
  messaging/                RabbitMQ и адаптер уведомлений
```

`auth.Service` работает через узкие интерфейсы аккаунтов, OTP, JWT, сессий и
уведомлений. Он не обращается к конкретным клиентам инфраструктуры.
`auth.Controller` преобразует protobuf в вызовы сервиса и доменные ошибки в
статусы gRPC. Репозиторий принимает `QueryRow`, поэтому работает с пулом,
соединением или транзакцией. Ошибки сохраняют цепочку `errors.Is` / `errors.As`.

Новые аккаунты получают UUID v4, `IsPhoneVerified=false` и время UTC.
Существующие строковые ID Prisma сохраняются. Репозиторий возвращает фактически
записанную строку.

## JWT и переход с Nest

Access JWT подписывается HS256 с `JWT_SECRET`, содержит совместимые с gateway
и Go-сервисами поля `userId`, `phone`, `iat`, `exp`, а также `tokenType` и UUID
`jti`. Refresh подписывается отдельным ключом HMAC-SHA256, производным от
`JWT_SECRET` с меткой `unison/auth/refresh/v1`, чтобы существующие access-валидаторы
не принимали refresh как access.

После перехода с Nest пользователям понадобится повторный вход для получения
нового refresh. Старые Nest access/refresh JWT принимаются только для отзыва
при Logout после проверки подписи и срока действия. Это позволяет закрывать
старые сессии, пока gateway ещё принимает их access-токены.
Отзыв использует общий Redis-ключ `jwt:blacklist:<SHA256 токена>` до истечения JWT.

## RabbitMQ и завершение работы

Очередь объявляется с `durable=true`. OTP отправляется как persistent JSON-пакет
NestJS `{pattern, data}` через default exchange. Публикация ожидает подтверждение
брокера и возвращает ошибку, если сообщение нельзя направить в очередь.
При ошибке публикации текущий OTP и cooldown отменяются, чтобы запросить новый.

Подключение и публикация ограничены 5 секундами. После потери RabbitMQ процесс
завершается с ошибкой; восстановление выполняется перезапуском сервиса.
Автоматических повторов публикации нет: при таймауте доставка может быть
неизвестна. `SIGINT` и `SIGTERM` останавливают приём запросов, ждут завершения
активных RPC до 5 секунд и закрывают соединения в обратном порядке.

## Проверки

```sh
make test
make vet
make build

# Интеграционные тесты PostgreSQL, Redis и RabbitMQ, включая полный gRPC-вход.
AUTH_TEST_DATABASE_URL='postgres://postgres:123456@localhost:5433/unison_messanger_auth' \
AUTH_TEST_REDIS_ADDR=localhost:6379 AUTH_TEST_REDIS_USER=default \
AUTH_TEST_REDIS_PASSWORD=123456 RMQ_TEST_URL=amqp://guest:123456@localhost:5672 \
  go test -race -count=1 -timeout 60s ./...
```

Без этих переменных тесты внешних зависимостей пропускаются. Обычные тесты
используют Redis в памяти и локальный gRPC. Интеграционные тесты создают временные
таблицы и изолированную схему с откатом транзакции, собственные Redis-ключи и
RabbitMQ-очереди. Они проверяют миграции, сохранение Prisma-данных, событие OTP,
попытки входа, ротацию refresh и отзыв токенов, не отправляя тестовые SMS.
