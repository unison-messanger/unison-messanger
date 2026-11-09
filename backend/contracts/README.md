# Contracts

Общие контракты сервисов Unison. `proto/` — единственный источник определений
gRPC API и сообщений событий. Из него Buf генерирует SDK для TypeScript/NestJS
и Go. Новый язык подключается плагином в `buf.gen.yaml`.

```text
proto/                  # Общие схемы, без зависимости от языка реализации
  auth.proto            # auth.v1.AuthService
  users.proto           # users.v1.UsersService
  events/auth/v1/        # auth.events.v1.OtpRequestedEvent
  layout/v1/            # layout.v1.LayoutService
gen/
  ts/                   # Сгенерированные NestJS-типы и декораторы
  go/                   # Сгенерированные protobuf-типы и gRPC client/server
src/                    # Публичный npm API: пути к proto и экспорты событий
go.mod                  # Самостоятельный Go-модуль контрактов
buf.yaml                # Проверки схем и обратной совместимости
buf.gen.yaml            # Плагины, их версии и Go import paths
```

Сгенерированные файлы хранятся в Git. Их не нужно создавать при установке npm
пакета или подключении Go-модуля; редактировать их вручную нельзя.

## Генерация и проверка

Для разработки контрактов нужны Node.js 20+, Yarn 1 и Go 1.24+.
Отдельный `protoc` и глобальная установка генераторов не нужны: Buf установлен
через devDependencies, Go-плагины запускаются с закреплёнными версиями.
Первая генерация загружает Go-плагины через Go module proxy.

Из `backend/contracts`:

```sh
yarn install --frozen-lockfile
yarn generate
yarn lint
yarn build
yarn test
go test ./...
```

`yarn generate` пересоздаёт `gen/ts` и `gen/go`. `yarn format` форматирует схемы.
`yarn test` проверяет упакованный npm-пакет и вызывает Go gRPC-сервер из Node.js
с теми же настройками protobuf loader, что использует gateway. Go-тесты также
проверяют optional-поля профиля и JSON-представление OTP.

Проверить совместимость схем с конкретным коммитом монорепозитория:

```sh
yarn breaking --against '../../.git#ref=HEAD,subdir=backend/contracts/proto'
```

CI в корневом `.github/workflows/contracts.yaml` выполняет эти проверки и
отклоняет изменения, если SDK не были перегенерированы. Проверка pull request
сравнивает схемы с базовым коммитом.

## TypeScript / NestJS

Текущие импорты сервисов сохранены:

```ts
import { PROTO_PATHS, type OtpRequestedEvent } from '@unison-messanger/contracts';
import {
  AUTH_V1_PACKAGE_NAME,
  AUTH_SERVICE_NAME,
  type AuthServiceClient,
  type AuthServiceController,
} from '@unison-messanger/contracts/gen/auth';
import type { UsersServiceClient } from '@unison-messanger/contracts/gen/users';
```

npm-пакет содержит скомпилированный JavaScript, `.d.ts` и исходные `.proto`.
`PROTO_PATHS` указывает на схемы внутри установленного пакета.
Интерфейс `OtpRequestedEvent` теперь генерируется из Protobuf и по-прежнему
экспортируется из корня пакета. `prepack` собирает пакет перед `npm pack` или
`npm publish`; после изменения схем сначала выполняйте `yarn generate`.

## Go

Модуль: `github.com/unison-messanger/unison-messanger/backend/contracts`.
Go-сервису для использования готовых контрактов Node.js не требуется.

Для локальной разработки из будущего `backend/auth-service` с собственным
`go.mod`:

```sh
go mod edit -replace=github.com/unison-messanger/unison-messanger/backend/contracts=../contracts
go get github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1
```

Использование в сервере:

```go
import (
    authv1 "github.com/unison-messanger/unison-messanger/backend/contracts/gen/go/auth/v1"
    "google.golang.org/grpc"
)

type AuthServer struct {
    authv1.UnimplementedAuthServiceServer
}

// Реализуйте SendOtp, VerifyOtp, Refresh и Logout на AuthServer.
func Register(server *grpc.Server, auth *AuthServer) {
    authv1.RegisterAuthServiceServer(server, auth)
}
```

Также доступны `gen/go/users/v1` и `gen/go/events/auth/v1`.
Для подключения через удалённый Go proxy сначала нужен коммит с модулем
и сгенерированными файлами. Теги релизов вложенного Go-модуля должны иметь
префикс `backend/contracts/`, например `backend/contracts/v1.4.0`.
Для приватного репозитория настройте Git-доступ и `GOPRIVATE` для его пути.
Версия npm-пакета задаётся независимо в `package.json`.

## События RabbitMQ

Protobuf описывает **payload** `OtpRequestedEvent`. Транспорт существующего
`notification-service` остаётся JSON-пакетом NestJS:

```json
{
  "pattern": "auth.otp.requested",
  "data": { "phone": "+79990000000", "code": "012345" }
}
```

Go-реализация должна сериализовать payload через `protojson`, вложить его в
`data` и отправить JSON через default exchange (`""`) в `notifications_queue`
(либо в настроенное имя этой очереди). Поле `id` следует опускать: NestJS
использует его для RPC с ответом. `pattern` находится в теле сообщения;
одного AMQP routing key для выбора обработчика недостаточно.

```go
payload, err := protojson.Marshal(&autheventsv1.OtpRequestedEvent{
    Phone: "+79990000000",
    Code:  "012345",
})
if err != nil {
    return err
}
body, err := json.Marshal(struct {
    Pattern string          `json:"pattern"`
    Data    json.RawMessage `json:"data"`
}{Pattern: "auth.otp.requested", Data: payload})
// Проверьте err и опубликуйте body как application/json.
```

## Изменение и расширение контрактов

- Меняйте определения в `proto/`, затем выполняйте генерацию и проверки.
- Сохраняйте protobuf package names, имена RPC и номера полей. Удалённые
  поля и имена помечайте `reserved`; несовместимый API выносите в новый `v2`.
- Не меняйте JSON-формат RabbitMQ независимо от его потребителей.
- `optional string` отличает отсутствие значения от пустой строки; в Go это
  указатель, в TypeScript — optional-поле.
- Для нового Go-контракта добавьте соответствующий `go_package` override в
  `buf.gen.yaml`. Схемы остаются независимыми от языка.
- Для нового языка добавьте закреплённый генератор с выводом в `gen/<язык>`
  и его собственную упаковку. Каталоги `gen/*` должны содержать только
  генерируемые файлы: `clean: true` очищает их при генерации.

Существующие `auth.proto` и `users.proto` сохраняют пути ради совместимости.
По этой причине в lint отключены только проверки расположения пакетов и
общих имён RPC-ответов. Генерация следует [конфигурации Buf](https://buf.build/docs/configuration/v2/buf-gen-yaml/).

## Конфигурации UI layouts

[Контракт экранов `auth` и `home`](layouts/README.md) определён в
`proto/layout/v1/layout.proto`: `layout.v1.LayoutService.GetLayout` возвращает
метаданные и типизированную ветку `auth` либо `home`. Сгенерированные SDK доступны
в Go-пакете `gen/go/layout/v1` и npm-пути
`@unison-messanger/contracts/gen/layout/v1/layout`; исходная схема — через
`PROTO_PATHS.LAYOUT`. Примеры Protobuf JSON находятся в `layouts/v1/examples`.

Сервер [`layout-constructor`](../layout-constructor/README.md) реализован на Go:
конфигурации хранятся в отдельной PostgreSQL-базе, проверяются на сгенерированных
моделях и публикуются через явные команды миграции, seed и импорта.
Gateway подключен через gRPC: `GET /bdui/layout/auth` и `GET /bdui/layout/home`
возвращают layout, а `GET /bdui/bottom-sheet` адаптирует навигацию `home` для
существующего фронтенда. Полное подключение layouts на фронтенде еще не реализовано.
Публичный HTTP-контракт и генерация TypeScript для фронтенда будут опираться
на OpenAPI gateway (`/docs`, `/openapi.yaml`).
