# users-service-golang

Сервис пользователей хранит профили, историю аватаров и настройки в PostgreSQL.
Gateway вызывает `users.v1.UsersService` по gRPC и передаёт настройки только для
пользователя из JWT. Содержимое аватаров хранится через `media-service`.

## Локальный запуск

Создайте базу PostgreSQL `unison_messanger_users`. Из корня репозитория выполните

```sh
cp -n backend/users-service-golang/.env.example backend/users-service-golang/.env
make -C backend/users-service-golang migrate
yarn --cwd backend start:users
```

Настройте подключение в `.env` через `DATABASE_URL` или `DATABASE_*`. Команда
`migrate` подходит для пустой и существующей базы. Она переносит
одиночные аватары в историю и заполняет отсутствующие настройки. Повторный
запуск применяет только новые миграции.

По умолчанию gRPC слушает `localhost:50052`. Этот адрес должен совпадать с
`USERS_GRPC_URL` в gateway. `MEDIA_GRPC_TARGET` должен указывать на gRPC-адрес
Media Service, а `JWT_SECRET` должен совпадать с секретом Media Service.
`MEDIA_PUBLIC_URL` переопределяет базовый адрес публичных ссылок на аватары.

Аватары отображаются от старых к новым. Последний аватар считается текущим.
Сервис принимает JPEG, PNG, WebP и GIF размером до 32 МиБ и хранит до 10
аватаров на пользователя. При удалении аватара или профиля сервис сохраняет
задания на удаление связанных объектов в той же транзакции PostgreSQL.
Фоновый обработчик повторяет удаление при временных сбоях Media Service.

## Проверки

```sh
make -C backend/users-service-golang test
make -C backend/users-service-golang vet
```

Задайте `USERS_TEST_DATABASE_URL`, чтобы запустить также интеграционные тесты.
Тесты создают и удаляют отдельные схемы в указанной базе PostgreSQL.
