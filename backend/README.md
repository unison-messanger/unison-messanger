# Backend

Публичный API доступен через Nginx reverse proxy по `http://localhost:8000`.
Фронтенд использует этот адрес для авторизации, профилей, layouts, чатов,
вложений и WebSocket. Медиа для публичной статики и микрофронтендов остаётся
на отдельном адресе `http://localhost:8081`.

| Публичный маршрут | Сервис |
| --- | --- |
| `/auth/*`, `/users/*`, `/bdui/*` | `gateway-service`, `127.0.0.1:4000` |
| `/docs`, `/openapi.yaml`, `/health/*` | `gateway-service` |
| `/v1/*` | HTTP API `chat-service`, `127.0.0.1:8080` |
| `/ws` | WebSocket `chat-service` |

Gateway вызывает auth, users и layout-constructor по внутренним API.
Чат проверяет JWT и права на комнаты самостоятельно. Nginx сохраняет пути,
query-параметры, cookies, заголовки авторизации и WebSocket subprotocols.
CORS настраивается в gateway и chat для адреса фронтенда, обычно
`http://localhost:3000`. Gateway и чат по умолчанию слушают loopback;
внешние подключения к API принимает Nginx.

## Локальный запуск

Требуются Node.js, Yarn, Go, Nginx и Docker для PostgreSQL, Redis и RabbitMQ.
На macOS Nginx можно установить через `brew install nginx`.
Подготовьте `.env`, базы и зависимости сервисов согласно их README;
контракты и запуск gateway описаны в [gateway-service/README.md](gateway-service/README.md).

Из корня репозитория:

```sh
yarn --cwd backend docker:up
yarn --cwd backend start
```

Общий запуск включает Nginx. Если сервисы уже запущены отдельно:

```sh
yarn --cwd backend start:proxy
```

Проверка конфигурации и интеграционные тесты с настоящим Nginx:

```sh
yarn --cwd backend check:proxy
yarn --cwd backend test:proxy
```

Тесты поднимают временные HTTP-сервисы на свободных портах и проверяют
маршрутизацию, CORS, авторизацию, refresh cookies, multipart-загрузку и
обмен WebSocket-сообщениями. PostgreSQL, Redis и запущенный бэкенд не нужны.
Конфигурация, PID и временные файлы Nginx создаются в отдельном временном
каталоге и удаляются после остановки процесса.

## Адреса и окружение

Переменные reverse proxy передаются через окружение команды запуска:

| Переменная | По умолчанию |
| --- | --- |
| `API_PROXY_PORT` | `8000` |
| `GATEWAY_UPSTREAM` | `127.0.0.1:4000` |
| `CHAT_UPSTREAM` | `127.0.0.1:8080` |
| `NGINX_BIN` | `nginx` из `PATH` |

Upstream задаётся как `host:port`, без протокола и пути. Например:

```sh
API_PROXY_PORT=9000 yarn --cwd backend start:proxy
```

При смене публичного адреса установите один и тот же URL:

- `PUBLIC_API_URL` во `frontend/core/.env.local` — весь HTTP API и WebSocket;
- `PUBLIC_BASE_URL` в `backend/chat-service/.env` — публичные ссылки на вложения.

Перезапустите фронтенд и чат после изменения этих параметров. Отдельная
переменная `PUBLIC_CHAT_API_URL` больше не используется.

Шаблон [reverse-proxy/nginx.conf.template](reverse-proxy/nginx.conf.template)
предназначен для текущего запуска сервисов на хосте. При контейнеризации
задайте адреса контейнеров через upstream-переменные, а для gateway и чата —
соответственно `HTTP_BIND_ADDRESS=0.0.0.0` и `SERVER_ADDRESS=:8080`.
В production используйте публичный HTTPS-адрес, завершайте TLS на внешнем
ingress или в конфигурации Nginx и оставляйте порты внутренних сервисов
доступными только внутри сети приложения.
