# Settings microfrontend

Independent Module Federation V1 remote in `frontend/microfronts/settings`.
Uses **Rspack** by default; set `USE_RSPACK=false` to use **Webpack**. Both
bundlers produce the same `unison_settings` container and public modules.

The initial page contains an RU/EN interface language setting. It applies
immediately through core's existing locale provider, which persists the choice
under `unison-locale`. The remote owns its translations and page title. Core
owns authentication, navigation and persistence. Presentation lives in separate
desktop/mobile components in `@unison-messanger/ui-kit`.

## Development

Run from `frontend`:

```sh
npm install
npm run dev:settings
```

Start core with `npm run dev` or `npm run dev:mobile` in another terminal.
Open `/settings` after signing in. Desktop also has a Settings entry in its
sidebar menu; mobile uses the existing bottom navigation. Core loads settings
only when the route opens. An unavailable remote shows a retry action and a
link back to chats.

The remote runs on port **3003** (`HOST`/`PORT` or `--host`/`--port` overrides).
It serves `remoteEntry.js` and assets, without its own HTML/router.
For Webpack, run `USE_RSPACK=false npm run dev:settings`.

## Build and serve

```sh
npm run build:settings
npm run start:settings
```

To build with Webpack: `USE_RSPACK=false npm run build:settings`.
Build core independently with `npm run build`. The complete `dist` directory
is the deployable artifact: preserve `remoteEntry.js` and every asset. Chunks
load relative to the remote entry (`publicPath: 'auto'`). Production serving
supports CORS and immutable caching for hashed assets, with uncached remote
entry responses.

Core's server reads `SETTINGS_REMOTE_URL` at startup and includes it in the
uncached `/runtime-config.js` and content security policy. Its development
default is `http://localhost:3003/remoteEntry.js`; production defaults to
`/microfrontends/settings/remoteEntry.js`, which must be routed to the deployed
artifact by the web server. Alternatively set an absolute HTTP(S) URL or a
same-origin path. For local production testing:

```sh
SETTINGS_REMOTE_URL=http://localhost:3003/remoteEntry.js npm run start
```

## Contract

The type-only boundary is [`frontend/contracts/settings.ts`](../../contracts/settings.ts).
Core never imports implementation sources from this workspace.

| Module | Exports |
| --- | --- |
| `settings/desktop` | `DesktopSettingsPage`, `SETTINGS_CONTRACT_VERSION = 1` |
| `settings/mobile` | `MobileSettingsPage`, `SETTINGS_CONTRACT_VERSION = 1` |

Both pages accept `locale`, `onLocaleChange` and `onBack`. They use the host's
React singleton. UI kit code and styles are bundled with the remote so it can
be built and released independently.

From `frontend`, run `npm run typecheck --workspace @unison-messanger/settings`,
`npm run lint --workspace @unison-messanger/settings`, and
`npm run test --workspace @unison-messanger/settings` for checks. The tests
compile both bundlers with injected dev-server entries to verify that hosts
can load the container using only `remoteEntry.js`.
