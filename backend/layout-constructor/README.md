# Layout constructor

Go-сервис опубликованных UI-конфигураций для экранов авторизации и главной
страницы. Возвращает типизированный `layout.v1.LayoutService.GetLayout` через
gRPC. Содержимое хранится в PostgreSQL, а не в исходниках gateway или JSON-файлах
запущенного сервиса. Gateway подключен через gRPC и предоставляет
`GET /bdui/layout/auth`, `GET /bdui/layout/home` и совместимый
`GET /bdui/bottom-sheet`. Существующий фронтенд получает навигацию через последний
маршрут; подключение полного layout авторизации и главной страницы на фронтенде
остается отдельным этапом. Настройки и HTTP-контракт — в
[`gateway-service/README.md`](../gateway-service/README.md).

Контракт и правила полей описаны в
[`backend/contracts/layouts`](../contracts/layouts/README.md).
Используются сгенерированные protobuf-модели из `backend/contracts` без
параллельных DTO и JSON Schema. Верстка, обработчики действий и правила
авторизации остаются на стороне существующих компонентов и сервисов.

## Первый запуск

Нужны Go 1.25+ и PostgreSQL 15. Для локальной разработки используется уже
существующий инфраструктурный Docker Compose; приложение запускается на хосте.
Из корня репозитория:

```sh
cd backend
yarn docker:up
docker compose -f docker/docker-compose.yaml exec postgres \
  createdb -U postgres unison_messanger_layout
cd layout-constructor
cp .env.example .env
make migrate
make seed
make start
```

`createdb` выполняется один раз для новой базы. Если база уже существует,
повторять его не нужно. Учетные данные должны соответствовать существующему
PostgreSQL; при другом администраторе замените `-U postgres`.

`make migrate` явно создает схему `layout_constructor` и таблицу
`layout_documents` в отдельной базе `unison_messanger_layout`. Сервер не запускает
миграции автоматически. Повторное выполнение миграции безопасно.

Запуск контейнера PostgreSQL сам по себе не создаёт базу сервиса. Ошибка
`database "unison_messanger_layout" does not exist` означает, что сначала нужен
шаг `createdb` из инструкции выше. Миграции создают таблицы в уже существующей
базе; `make start` не создаёт ни базу, ни таблицы.

`make seed` добавляет четыре исходные публикации: `auth` и `home` для `ru` и `en`.
Уже существующие ключи `(screen, schema_version, locale)` он пропускает: повторный
seed сохраняет изменения, сделанные в БД. Исходные примеры встроены в seed-команду
из `internal/seeds/fixtures`, их источник — `backend/contracts/layouts/v1/examples`.
Все URL изображений при seed строятся от `MEDIA_PUBLIC_URL` с сохранением
`/files/bdui/...` и префикса пути, если он есть у базового URL.

После подготовки базы `yarn start:layout` из `backend` запускает только этот
сервис. Общий `yarn start` также включает его. Эти команды не создают базу,
не мигрируют и не заполняют ее.

## Настройки

`.env` читается относительно рабочей директории сервиса; переменные окружения
имеют приоритет. Пример — [`.env.example`](.env.example).

| Переменная | По умолчанию | Назначение |
| --- | --- | --- |
| `POSTGRES_URI` | не задана | Полная строка подключения; установленная переменная заменяет `DATABASE_*` и не может быть пустой. |
| `DATABASE_USER` | `postgres` | Пользователь PostgreSQL. |
| `DATABASE_PASSWORD` | пустая строка | Пароль; в `.env.example` явно задано локальное значение `123456`. |
| `DATABASE_HOST` | `localhost` | Адрес PostgreSQL. |
| `DATABASE_PORT` | `5433` | Порт существующего Compose на хосте. |
| `DATABASE_NAME` | `unison_messanger_layout` | Отдельная база сервиса. |
| `GRPC_HOST` | `127.0.0.1` | Интерфейс gRPC. |
| `GRPC_PORT` | `50053` | Порт gRPC. |
| `HTTP_HOST` | `127.0.0.1` | Интерфейс HTTP health-проверок. |
| `HTTP_PORT` | `8083` | Порт HTTP health-проверок. |
| `REQUEST_TIMEOUT` | `3s` | Максимальная длительность обработки запроса. |
| `DB_CONNECT_TIMEOUT` | `10s` | Таймаут подключения к БД. |
| `MEDIA_PUBLIC_URL` | `http://localhost:8081` | Публичный HTTP(S) адрес media; используется только при seed. |

Базовый media URL должен быть абсолютным HTTP(S) URL с именем хоста и без
учетных данных. Для клиентов вне локального компьютера укажите доступный им
адрес. Сервер возвращает сохраненные URL; изменение `MEDIA_PUBLIC_URL` само по
себе не переписывает опубликованные документы.

## Чтение конфигурации

Включены gRPC reflection и стандартный `grpc.health.v1.Health`.
При установленном `grpcurl`:

```sh
grpcurl -plaintext -d '{"screen":"SCREEN_AUTH","locale":"en-US","schemaVersion":1}' \
  127.0.0.1:50053 layout.v1.LayoutService/GetLayout
grpcurl -plaintext -d '{"service":"layout.v1.LayoutService"}' \
  127.0.0.1:50053 grpc.health.v1.Health/Check
curl -f http://127.0.0.1:8083/health/live
curl -f http://127.0.0.1:8083/health/ready
```

`/health/live` проверяет работающий процесс, `/health/ready` — готовность схемы
и доступность БД. Стандартный gRPC health отражает готовность сервиса.
Health-проверки не являются публичным API для получения layout.

Язык нормализуется: `en-US` и `en_US` выбирают `en`, неизвестный или пустой язык —
`ru`. При отсутствии публикации на английском выбирается русская; ответ содержит
фактическую локаль. Поврежденный документ и сбой БД возвращают ошибку, а не
скрываются за языковым fallback. Поддерживается только `schemaVersion: 1`.

## Публикация изменений

Подготовьте полный `GetLayoutResponse` в формате Protobuf JSON. Например,
скопируйте `../contracts/layouts/v1/examples/ru/auth.json` в отдельный файл,
измените тексты, публичные URL изображений и `revision`, затем выполните:

```sh
make import FILE=/absolute/path/auth-ru.json
# Эквивалент без Make:
go run ./cmd/import -file /absolute/path/auth-ru.json
```

Файл содержит `schemaVersion`, `revision`, `locale` и ровно одну ветку `auth` или
`home`; полей `screen` и `content` в нем нет. Команда проверяет protobuf JSON и
семантику содержимого до записи и определяет экран по ветке. Неизвестные поля,
неподдерживаемые версии, неверные ключи действий, маршруты, URL, цвета и
плейсхолдеры отклоняются.

Импорт вставляет новый документ либо обновляет публикацию с тем же ключом.
При изменении содержимого необходимо изменить `revision`; это непрозрачный
идентификатор, а не число для сравнения. Импорт одинакового документа с прежней
ревизией допустим. Новые значения читаются из БД без перезапуска сервера.
Прямые изменения JSONB проходят ту же проверку при чтении; для публикации
предпочтительна команда импорта, проверяющая документ до записи.

В `content JSONB` хранится только `AuthLayout` либо `HomeLayout`. Метаданные
`screen`, `schema_version`, `locale`, `revision` и временные метки находятся в
отдельных колонках таблицы `layout_constructor.layout_documents`.

## Проверки и команды

```sh
make build
make test
make vet
```

По умолчанию тесты, требующие PostgreSQL, пропускаются. Для их обязательного
выполнения укажите отдельную тестовую БД:

```sh
LAYOUT_TEST_DATABASE_URL='postgresql://postgres:postgres@127.0.0.1:5432/layout_test?sslmode=disable' \
  go test -race -count=1 ./...
```

Тесты PostgreSQL используют изолированную схему во внешней транзакции с rollback.
При заданной переменной недоступная БД вызывает падение тестов. CI отдельно
поднимает PostgreSQL 15 и выполняет этот набор; общие Go-проверки включают сервис
в `backend/Makefile` и `.github/workflows/go-services.yaml`.
