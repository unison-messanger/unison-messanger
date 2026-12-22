# Settings microfrontend

Independent Module Federation V1 remote in `frontend/microfonts/settings`.
Uses **Rspack** by default; set `USE_RSPACK=false` to use **Webpack**. Both
bundlers produce the same `unison_settings` container and public modules.

The interface language setting uses the language options and translations
that core receives from `tanker-service` through the gateway. Core persists
the active language under `unison-locale` and owns authentication and
navigation. The remote sets the page title and renders the desktop and mobile
components from `@unison-messanger/ui-kit`.

## Development

Run from `frontend`:

```sh
npm install
npm run dev:settings
```

Start the backend services and then start core with `npm run dev` or
`npm run dev:mobile` in another terminal.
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
| `settings/desktop` | `DesktopSettingsPage`, `SETTINGS_CONTRACT_VERSION = 2` |
| `settings/mobile` | `MobileSettingsPage`, `SETTINGS_CONTRACT_VERSION = 2` |

Both pages accept `locale`, `messages`, `localeOptions`, `onLocaleChange` and
`onBack`. Optional `profile`, `onOpenProfile`, and `onEditProfile` props connect
the account header and profile menu to the host's existing profile and editor.
`onLogout` connects the standalone logout button to the host's session revocation.
Optional `appearance` supplies the current theme and a theme change callback.
These additions are backward-compatible with contract version 2. Settings are
grouped into separate screens for devices, notifications, security, appearance,
language, and help; screens appear only when the host supplies their actions.
The host owns theme persistence under `stream-theme` and applies it at startup.
 The host resolves `onLocaleChange` once it loads the new translations
and applies the locale. If it rejects, the page keeps its current selection and
shows an error. Deploy this remote with a core build that supports contract
version 2. The pages use the host's React singleton and bundle the UI kit code
and styles with the remote.

From `frontend`, run `npm run typecheck --workspace @unison-messanger/settings`,
`npm run lint --workspace @unison-messanger/settings`, and
`npm run test --workspace @unison-messanger/settings` for checks. The tests
compile both bundlers with injected dev-server entries to verify that hosts
can load the container using only `remoteEntry.js`.

## Devices

The mobile and desktop Devices screens use `readSessions` and `revokeSession`.
They separate the current device from other sessions and provide an edit mode,
individual revocation, and confirmed termination of other sessions. Revocation
re-reads the list and excludes the current session; failed requests remain
available for retry. Encryption device keys are managed in Security.
