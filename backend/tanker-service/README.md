# Tanker service

Tanker читает переводы интерфейса из PostgreSQL при каждом запросе. Новый язык,
каталог, ключ или изменённый перевод становятся доступны после записи в БД.

## Первый запуск

Нужны Go 1.25+ и PostgreSQL 15. Для локального окружения используйте существующий
Docker Compose. Из корня репозитория:

```sh
yarn --cwd backend docker:up
docker compose -f backend/docker/docker-compose.yaml exec postgres \
  createdb -U postgres unison_messanger_tanker
cp backend/tanker-service/.env.example backend/tanker-service/.env
make -C backend/tanker-service migrate
make -C backend/tanker-service seed
yarn --cwd backend start:tanker
```

Учетные данные в `.env` должны соответствовать вашему PostgreSQL. `createdb`
нужен один раз. `make migrate` создаёт схему `tanker`, `make seed` добавляет
начальные переводы `core`, `auth` и `settings` из каталога `catalogs/`. Повторный
seed сохраняет существующие записи. Общий `yarn --cwd backend start` тоже
запускает Tanker. При запуске сервис выполняет только чтение из БД.

Сервис по умолчанию слушает `127.0.0.1:8084`. Адрес задаётся через
`TANKER_HTTP_ADDRESS`, подключение к БД — через `POSTGRES_URI` или `DATABASE_*`,
как в [`.env.example`](.env.example). При смене адреса обновите `TANKER_HTTP_URL`
на стороне gateway. `GET /health` проверяет доступ к метаданным языков в БД.

## API

Фронтенд обращается к gateway по своему `PUBLIC_API_URL`. Все маршруты
переводов доступны без токена.

| Запрос | Ответ |
| --- | --- |
| `GET /tanker/locales` | `{ defaultLocale, locales: [{ locale, label }] }` |
| `GET /tanker/translations/:namespace/:locale` | JSON-объект с ключами и переводами |
| `GET /tanker/translations/:namespace/:locale?key=<key>` | `{ key, value }` |

```sh
curl 'http://localhost:4000/tanker/translations/auth/en?key=auth.login'
```

Пустой или повторяющийся параметр `key` возвращает `400`. Для известных языка и
каталога сервис берёт отсутствующие ключи из каталога языка по умолчанию.
Неизвестный язык, каталог или ключ возвращает `404`. При недоступности БД
сервер возвращает `503`, при таймауте запроса — `504`.

## Хранение и обновление

- `tanker.locales` хранит `code`, отображаемый `label` и флаг `is_default`.
  Языковые коды задаются в формате BCP 47, например `fr` или `pt-BR`.
- `tanker.namespaces` хранит названия каталогов.
- `tanker.translations` хранит `value` по составному ключу `(namespace, locale, key)`.

Новый язык добавляется в `tanker.locales`, а его переводы — в `tanker.translations`.
Для нового каталога сначала создайте запись в `tanker.namespaces`. Изменения
публикуются при фиксации транзакции. В переводах сохраняйте используемые
приложением параметры подстановки, например `{seconds}`. JSON-файлы нужны для
начального заполнения новой БД.

## Проверки

```sh
go test -race ./...
```

Для интеграционной проверки укажите отдельную тестовую БД без схемы `tanker`
через `TANKER_TEST_DATABASE_URL`. Тест выполняет миграцию и записи внутри
транзакции с откатом.
