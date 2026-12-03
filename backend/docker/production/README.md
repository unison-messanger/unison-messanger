# Развёртывание STREAM на удалённом сервере

Подготовьте Linux-сервер с Docker Engine, Buildx и Docker Compose v2, два поддомена в
одной DNS-зоне и сертификат TLS на оба имени. Nginx принимает HTTP и HTTPS на
портах 80 и 443, перенаправляет HTTP на HTTPS и маршрутизирует веб-интерфейсы,
API и WebSocket. PostgreSQL, Redis, RabbitMQ и внутренние интерфейсы
микросервисов доступны в сети Compose.

## Настройка

1. Разместите исходное дерево STREAM на сервере. Скопируйте
   `backend/docker/production/environment.example` в
   `backend/docker/.env.production` и ограничьте доступ к файлу командой
   `chmod 600 backend/docker/.env.production`.
2. Укажите реальные имена мессенджера и панели администратора. Поместите
   `fullchain.pem` и `privkey.pem` в каталог `STREAM_TLS_DIR`. Включите обновление
   сертификата средствами хостинга и перезагрузку Nginx после обновления.
3. Сгенерируйте отдельное значение `openssl rand -hex 32` для каждого пароля
   базы, Redis и RabbitMQ, а также для `JWT_SECRET` и `COOKIES_SECRET`. Укажите
   существующий бакет S3, HTTPS-адрес и учётные данные с доступом к объектам
   бакета. Настройте `POSTGRES_BACKUP_DIR` на постоянном хранилище, доступном
   после отказа узла.
4. Настройте действующий проект SMS. При работе с NotiSend
   `NOTISEND_BASE_URL=https://sms.notisend.ru/api/message`. Заполните имя
   проекта и ключ API. Сервис передаёт номер из запроса на вход и ждёт
   подтверждения приёма SMS. [Документация NotiSend](https://notisend.ru/dev/sms/api/main/)

## Сборка и запуск

Выполните команды из `backend/docker`.

```sh
docker compose --env-file .env.production -f compose.production.yaml config --quiet
docker compose --env-file .env.production -f compose.production.yaml pull postgres redis rabbitmq
docker compose --env-file .env.production -f compose.production.yaml build auth gateway web admin-web edge
docker compose --env-file .env.production -f compose.production.yaml up -d --no-build --pull never
docker compose --env-file .env.production -f compose.production.yaml ps -a
```

Сборка использует Go 1.25, Node.js 24 и файлы блокировки зависимостей.
Образы содержат исполняемые Go-сервисы, собранные NestJS-приложения, обе
версии интерфейса, панель администратора и оба микрофронтенда.
При первом старте Compose создаёт пять баз, запускает миграции, загружает
начальные макеты и переводы, затем запускает микросервисы. Оболочка и
микрофронтенды привязаны к одному выпуску образов. При изменении публичного
домена пересоберите `web`, `admin-web` и `edge`.

Откройте https-адрес мессенджера, войдите по SMS и проверьте отправку сообщения
из двух браузерных сеансов. В `https://<домен>/health` проверьте ответ API.
Чтобы разрешить вход в панель, добавьте ID подтверждённого аккаунта в
`ADMIN_USER_IDS` и выполните
`docker compose --env-file .env.production -f compose.production.yaml up -d --no-build auth`.
Панель доступна по настроенному поддомену администратора.

## Обновление и восстановление

Указывайте уникальный `STREAM_RELEASE` для каждого выпуска. Храните локальные
образы предыдущего стабильного выпуска до проверки нового. Перед обновлением
сделайте резервную копию и проверьте её контрольные суммы. При сбое верните
значение `STREAM_RELEASE` к предыдущему выпуску и повторите запуск с
`--no-build`. Если схема данных изменилась несовместимо, сначала восстановите
состояние из проверенной копии. [Процедура резервного копирования и восстановления](../README.md)

Для сохранения образов выпуска после сборки выполните:

```sh
release=2026-11-24
docker image save -o "stream-${release}.tar" \
  "stream/go:${release}" "stream/backend:${release}" \
  "stream/web:${release}" "stream/admin:${release}" "stream/edge:${release}"
```

На целевом сервере загрузите архив командой `docker image load -i`, установите
то же значение `STREAM_RELEASE` и используйте шаг запуска без сборки.
Создавайте образы для архитектуры целевого сервера и переносите с ними
`compose.production.yaml`, исходный `docker-compose.yaml`, `pg-backup.sh` и
`production/init-databases.sh`.
