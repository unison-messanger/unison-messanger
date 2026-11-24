# Общие Go-пакеты

`github.com/unison-messanger/unison-messanger/backend/common-go` — общий модуль
инфраструктуры для Go-сервисов бэкенда.
Повторяющаяся реализация меняется здесь; сервисы хранят свою конфигурацию,
правила доступа и бизнес-логику.

| Пакет | Общая реализация |
| --- | --- |
| `logger` | Интерфейс логгера, адаптер `slog`, JSON и цветной текст, `With` и `WithGroup` |
| `env` | Чтение строк, чисел и duration с fallback, CSV, загрузка `.env` |
| `redis` | Подключение и проверка Redis, операции кеша, закрытие соединений |
| `postgres` | Формирование DSN, настройка и проверка пула соединений PostgreSQL |
| `token` | Проверка подписи JWT HS256 и обязательного `exp`, извлечение Bearer |
| `httpx` | JSON-ответы и CORS middleware с настройками сервиса |

## Использование

```go
import (
    "github.com/unison-messanger/unison-messanger/backend/common-go/env"
    "github.com/unison-messanger/unison-messanger/backend/common-go/logger"
)

log := logger.New().With("service", "chat-service")
port := env.Int("HTTP_PORT", 8080)
log.Info("starting server", "port", port)
```

`logger.New()` пишет JSON уровня debug и выше в stdout.
`logger.NewText(prefix)` сохраняет текстовый формат auth-сервиса, префикс
и поддержку `NO_COLOR`. Для другого уровня или назначения вывода используйте
`logger.NewWithHandler(slog.Handler)` вместо нового адаптера в сервисе.

`env.LoadDotEnv()` читает `.env` относительно рабочей директории сервиса.
Отсутствующий файл допустим: переменные могут передаваться окружением процесса.
Ошибки чтения и разбора возвращаются вызывающему коду; существующие переменные
окружения не перезаписываются. Пустые или невалидные значения в `String`, `Int`
и `Duration` заменяются переданным fallback.

`redis.New(ctx, options, log)` проверяет подключение через Ping и закрывает
клиент при ошибке. Таймаут и параметры подключения задаёт сервис. Отсутствующий
ключ в `Get` возвращает `"", nil`; исходный go-redis клиент доступен через
поле `Client` для Pub/Sub и остальных команд.

`postgres.ParseConfig(dsn)` возвращает настройки `pgxpool` и скрывает DSN в
ошибках разбора. Сервис задаёт параметры пула и передаёт контекст с таймаутом
в `postgres.Connect(ctx, cfg)`. `Connect` закрывает пул при ошибке `Ping`.
После успешного подключения пул закрывает вызывающий код.

`token.Verify` проверяет подпись и стандартные claims; `userId`, scope
и blacklist проверяются сервисом. В media сохраняется допуск времени 5 секунд,
в chat — проверка отзыва токена через Redis. CORS настраивается отдельно:
chat разрешает wildcard и credentials, media принимает только перечисленные
origins. `AllowWildcard` сам по себе не разрешает все origins: в списке также
должен присутствовать `*`.

## Подключение нового сервиса

У каждого сервиса остаётся свой `go.mod`. Для сервиса в `backend/<service>`:

```sh
go mod edit -require=github.com/unison-messanger/unison-messanger/backend/common-go@v0.0.0
go mod edit -replace=github.com/unison-messanger/unison-messanger/backend/common-go=../common-go
go mod tidy
```

Локальный `replace` позволяет собирать сервис из его директории без публикации
общего модуля. При сборке нужен соседний каталог `common-go`; сохраняйте эту
структуру и в Docker build context. `go.work` для существующих команд запуска
не требуется. Модуль `backend/contracts` по-прежнему содержит только контракты
API и сгенерированные SDK.

## Проверки

Из корня репозитория:

```sh
make -C backend test-go
make -C backend vet-go
make -C backend build-go
```

Команды проверяют общий модуль и все Go-сервисы. Тесты Redis используют
локальный miniredis, отдельный сервер Redis или PostgreSQL не нужен.
Те же модули проверяются в `.github/workflows/go-services.yaml` при изменении
общего кода или любого Go-сервиса. Добавляя новый сервис, включите его в
`GO_MODULES` в `backend/Makefile` и matrix/paths этого workflow.
