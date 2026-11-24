# Backend

При локальном запуске фронтенд обращается к сервисам напрямую.

| Адрес | Сервис | Маршруты |
| --- | --- | --- |
| `http://localhost:4000` | `gateway-service` | `/auth/*`, `/users/*`, `/bdui/*`, `/tanker/*`, `/docs`, `/openapi.yaml`, `/health` |
| `http://localhost:8080` | `chat-service` | API чата и вложений по `/v1/*`, WebSocket по `/ws` |
| `http://localhost:8081` | `media-service` | Публичная статика и микрофронтенды по `/files/*` |

Gateway вызывает auth, users, layout-constructor и [tanker-service](tanker-service/README.md) по внутренним API.
Чат проверяет JWT и права на комнаты самостоятельно. Gateway и чат по умолчанию
слушают loopback. В примерах `.env` разрешены запросы с `http://localhost:3000`.

## Локальный запуск

Требуются Node.js, Yarn, Go и Docker для PostgreSQL, Redis и RabbitMQ.
Подготовьте `.env`, базы и зависимости сервисов согласно их README;
контракты и запуск gateway описаны в [gateway-service/README.md](gateway-service/README.md).

Из корня репозитория:

```sh
yarn --cwd backend docker:up
yarn --cwd backend start
```

Общая команда запуска включает `tanker-service`. Перед первым запуском создайте
для него базу PostgreSQL, выполните миграции и загрузите исходные переводы.
Команды приведены в [tanker-service/README.md](tanker-service/README.md).

Общая команда запуска включает `users-service-golang`. Создайте базу
`unison_messanger_users`, подготовьте `.env` и выполните `make -C backend/users-service-golang migrate`
из корня репозитория. Миграции поддерживают пустую базу и базу с существующими
профилями, настройками и аватарами. Для отдельного запуска используйте
`yarn --cwd backend start:users`. Настройки описаны в
[users-service-golang/README.md](users-service-golang/README.md).
Go-сервис сохраняет задания на удаление файлов аватаров в PostgreSQL. Очистка
повторяется автоматически после восстановления `media-service`.

## Адреса и окружение

Если в локальном окружении был настроен общий адрес `http://localhost:8000`,
обновите URL и перезапустите фронтенд и бэкенд.

- В `frontend/core/.env.local` задайте `PUBLIC_API_URL=http://localhost:4000`
  и `PUBLIC_CHAT_API_URL=http://localhost:8080`.
- В `backend/chat-service/.env` задайте `PUBLIC_BASE_URL=http://localhost:8080`.
  Chat-service использует этот адрес в ссылках на вложения.

Для ручного запуска Nginx доступна команда `yarn --cwd backend start:proxy`.
Маршрутизацию этой конфигурации можно проверить через `yarn --cwd backend test:proxy`.
