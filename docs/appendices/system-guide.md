# Руководство системного программиста

## 1. Подготовка локальной среды на macOS

Установите Go 1.25, Make, Node.js 24 с npm, Yarn Classic, Colima, клиент Docker и Compose v2. Выполняйте команды из корня проекта. Скопируйте .env.example в .env в backend/docker и каталогах auth-service-golang, chat-service, gateway-service, layout-constructor, media-service, notification-service, tanker-service и users-service в backend. Для frontend/core создайте .env.local по образцу .env.example.

Сверьте пароли PostgreSQL, Redis и RMQ_URL с Docker. Для users-service задайте DATABASE_URL с портом 5433 и базой unison_messanger_users. Используйте общий JWT_SECRET в сервисах, проверяющих токены, и отдельный COOKIES_SECRET для шлюза. Заполните параметры S3 в media-service. Сначала запустите Colima, затем контейнеры.

```
colima start
yarn --cwd backend docker:up
docker compose -f backend/docker/docker-compose.yaml ps
```

Соберите локальный пакет контрактов до установки зависимостей шлюза и сервисов NestJS.

```
yarn --cwd backend install --frozen-lockfile
yarn --cwd backend/contracts install --frozen-lockfile
yarn --cwd backend/contracts build
for app in gateway-service users-service notification-service
do
  yarn --cwd "backend/$app" install --frozen-lockfile
done
npm --prefix frontend ci
npm --prefix frontend run build:ui-kit
npm --prefix frontend/admin ci
```

## 2. Создание баз и запуск стенда

Проверьте готовность PostgreSQL. Дождитесь сообщения accepting connections. Команды рассчитаны на локальную роль postgres. Сценарий создаст недостающие базы авторизации, пользователей, чатов, макетов и переводов. Чат применит свои миграции при старте.

```
cd backend/docker
docker compose exec postgres pg_isready -U postgres
docker compose exec -T -e PGUSER=postgres postgres sh -s \
  < production/init-databases.sh
cd ../..
make -C backend/auth-service-golang migrate
yarn --cwd backend/users-service prisma:generate
yarn --cwd backend/users-service prisma:push
make -C backend/layout-constructor migrate seed
make -C backend/tanker-service migrate seed
```

Запускайте команды в отдельных терминалах из корня проекта. Дождитесь запуска модулей входа и настроек на портах 3002 и 3003.

```
yarn --cwd backend start
npm --prefix frontend run dev:auth
npm --prefix frontend run dev:settings
npm --prefix frontend run dev
npm --prefix frontend/admin run dev
```

Откройте http://localhost:3000. Шлюз слушает порт 4000, чат 8080, медиа 8081, панель администратора 3011. При NODE_ENV=development в notification-service код входа выводится в локальный журнал. Для остановки нажмите Ctrl+C в терминалах, затем выполните команду из корня проекта.

```
yarn --cwd backend docker:down
```

## 3. Настройка рабочего сервера Linux

Установите Docker Engine, Buildx и Compose v2. Направьте два поддомена одной DNS-зоны на сервер. Для веб-трафика откройте порты 80 и 443. Внутренние службы доступны по именам в сети Compose. Из корня проекта перейдите в каталог развёртывания. Остальные команды выполняйте в нём, если явно не указан иной каталог.

```
cd backend/docker
cp -n production/environment.example .env.production
chmod 600 .env.production
openssl rand -hex 32
```

В .env.production задайте имена без схемы в STREAM_DOMAIN и STREAM_ADMIN_DOMAIN. Укажите уникальную метку STREAM_RELEASE и абсолютный путь STREAM_TLS_DIR к fullchain.pem и privkey.pem для обоих доменов. Повторите генерацию для каждого значения POSTGRES_PASSWORD, REDIS_PASSWORD, RABBITMQ_DEFAULT_PASS, JWT_SECRET и COOKIES_SECRET. Храните секреты отдельно от дистрибутива.

Укажите HTTPS-адрес S3_ENDPOINT, регион S3_REGION, бакет S3_BUCKET_NAME и ключи S3_ACCESS_KEY_ID и S3_SECRET_ACCESS_KEY. Для отправки SMS заполните NOTISEND_BASE_URL, NOTISEND_PROJECT_NAME и NOTISEND_API_KEY. В POSTGRES_BACKUP_DIR задайте абсолютный путь к постоянному хранилищу вне узла базы данных.

## 4. Сборка и перенос дистрибутива

На сборочном узле используйте исходное дерево нужного выпуска и архитектуру целевого сервера. Определите функцию для запуска Compose с рабочими параметрами. В каждом новом терминале определяйте её заново из backend/docker.

```
stream_compose() {
  docker compose --env-file .env.production \
    -f compose.production.yaml "$@"
}
stream_compose config --quiet
stream_compose pull postgres redis rabbitmq
stream_compose build auth gateway web admin-web edge
```

Сборка создаёт два образа серверных программ, клиент для компьютера и телефона, панель и Nginx с модулями входа и настроек. При смене STREAM_DOMAIN пересоберите web, admin-web и edge. Для переноса задайте r равным STREAM_RELEASE и сохраните образы вместе с инфраструктурой.

```
r=release-001
docker image save -o "stream-$r.tar" \
  "stream/go:$r" "stream/backend:$r" "stream/web:$r" \
  "stream/admin:$r" "stream/edge:$r" \
  postgres:15 redis:6.2 rabbitmq:3-management
sha256sum "stream-$r.tar" > "stream-$r.sha256"
```

Перенесите архив и контрольную сумму на сервер вместе с compose.production.yaml, docker-compose.yaml, pg-backup.sh и production/init-databases.sh. Сохраните структуру каталогов. Подготовьте .env.production на сервере с теми же доменами и меткой.

## 5. Развёртывание и контроль готовности

После переноса задайте прежнее значение r, проверьте контрольную сумму и загрузите образы. При сборке прямо на сервере начните с проверки конфигурации.

```
r=release-001
sha256sum -c "stream-$r.sha256"
docker image load -i "stream-$r.tar"
stream_compose config --quiet
stream_compose up -d --no-build --pull never
stream_compose ps -a
```

Задания database-init, auth-migrate, users-migrate, layout-init и tanker-init должны завершиться с кодом 0. Для пользователей выполняется prisma db push, а для макетов и переводов также загружаются исходные данные. При ошибке остановите обновление и изучите журнал задания. Не подтверждайте потерю данных при изменении схемы.

Подставьте домен клиента и проверьте шлюз. Дождитесь статуса healthy у chat. В двух браузерах войдите по SMS под разными аккаунтами. Проверьте доставку текста и файла, затем перезагрузите страницу и откройте переписку.

```
curl -fsS https://stream.example.invalid/health
```

Для доступа к панели внесите идентификатор подтверждённого администратора из GET /users/me в ADMIN_USER_IDS. Пустое значение закрывает доступ всем. Примените настройку и проверьте вход на втором домене.

```
stream_compose up -d --no-build auth
```

## 6. Резервное копирование и восстановление

Служба postgres-backup создаёт один набор в сутки по UTC. После сбоя она повторит попытку через пять минут. Режим --once пропускает дату с готовой копией. Перед обновлением остановите запись, укажите отдельный каталог для нового снимка и сохраните объекты S3 за тот же период. Базы копируются по очереди.

```
POSTGRES_BACKUP_DIR="/srv/stream/pre-update-$(date -u +%s)" \
  stream_compose run --rm --no-deps postgres-backup --once
```

В каталоге выбранной даты проверьте признак завершения и суммы файлов. По databases.tsv сопоставьте архивы с именами баз.

```
test -f .complete && sha256sum -c SHA256SUMS
cat databases.tsv
```

На отдельном чистом экземпляре PostgreSQL 15 создайте отсутствующие роли по globals.sql и назначьте сохранённые пароли. Задайте PGHOST, PGPORT, PGUSER и PGPASSFILE. Подставьте имя архива каждой отсутствующей базы. Для существующей пустой базы postgres опустите --create.

```
pg_restore --exit-on-error --create --dbname=postgres 0001.dump
```

Восстановите объекты S3 и проверьте вход, историю и файлы на изолированном стенде. Закрытые ключи чата сохраняются на устройствах. Для чтения старой переписки нужен браузер с исходным ключом. Запишите дату и результат проверки.

## 7. Мониторинг, диагностика и откат

Проверяйте доступность /health, сроки сертификатов, свободное место и возраст копий. Состояние postgres-backup станет unhealthy, если проверка не найдёт .complete за последние 26 часов. В панели администратора просматривайте состояние зависимостей через /admin/health.

```
stream_compose ps -a
stream_compose logs --since 15m edge gateway chat
stream_compose logs --tail 100 notification postgres-backup
```

При ошибке 502 проверьте адрес и состояние сервиса за Nginx. При сбое chat проверьте PostgreSQL и Redis. Их доступность контролирует внутренний маршрут /health/ready. При задержке SMS проверьте очередь RabbitMQ, потребителя notification и ответ поставщика. После обновления сертификата проверьте и перечитайте конфигурацию.

```
stream_compose exec edge nginx -t
stream_compose exec edge nginx -s reload
```

Для отката закройте внешний доступ, сохраните журналы и остановите сервисы, сохранив тома данных.

```
stream_compose stop
```

Верните предыдущие образы, файлы Compose и STREAM_RELEASE. При несовместимой схеме сначала восстановите проверенную копию. Откройте доступ только после повторной проверки из раздела 5.

```
stream_compose up -d --no-build --pull never
```
