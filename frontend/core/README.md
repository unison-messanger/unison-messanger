# Frontend (SPA)

This is a React SPA with React Router. Bundling is webpack-compatible: **Rspack** or **Webpack**, selected by `USE_RSPACK` in `.env.local`.

There are two app targets with separate bundles and separate layout trees:

- desktop → `src/desktop` → `dist/desktop`
- mobile → `src/mobile` → `dist/mobile`

Each platform owns its route composition and application adapters:

- `src/desktop/components`, `src/desktop/widgets`, `src/desktop/pages`, `src/desktop/layouts`
- `src/mobile/components`, `src/mobile/widgets`, `src/mobile/pages`, `src/mobile/layouts`

Hooks, API and domain stay in `src/features`, `src/entities`, `src/shared`, and `src/app`. Login pages, OTP flow, country selection and session management live in the independently built [auth microfrontend](../microfonts/auth/README.md). Core loads it through Module Federation, connects its platform entry points to `/login`, and supplies HTTP requests, locale, asset URLs and the destination after login through `AuthProvider`.

Reusable UI components, icons, and design-system styles live in the sibling [`@unison-messanger/ui-kit`](../ui-kit/README.md) npm package. Platform-specific presentation lives in `ui-kit/src/desktop` and `ui-kit/src/mobile`; this app supplies data, translations, routing, and callbacks. Route composition stays here.

## Getting Started

Install dependencies from the `frontend` workspace root:

```bash
cd frontend
npm install
```

For normal frontend development, run only core:

```bash
npm run dev
# Or: npm run dev:mobile
```

Open [http://localhost:3000](http://localhost:3000) for the selected core target. Keep the backend media service running: core loads the published auth release from its S3-backed media proxy when no local auth dev server is available. Core's development default is `AUTH_REMOTE_MODE=auto`, which is also the setting in this checkout's `.env.local`.

To edit auth, start its server in a second terminal from `frontend`:

```bash
npm run dev:auth
```

Reload the page to select the local auth server. Stop that server and reload to return to the latest published release. No core rebuild or restart is needed for this switch. Build/dev scripts build the UI kit before invoking Rspack or Webpack; core never bundles auth implementation code.

## Scripts

| Script | Description |
| --- | --- |
| `dev` / `dev:desktop` | Desktop dev server (port 3000) |
| `dev:mobile` | Mobile dev server (port 3000) |
| `dev:lan` | Desktop dev server on `192.168.1.102:3000` |
| `dev:auth` | Separate auth remote dev server (port 3002; run from `frontend`) |
| `build` | Production core builds for desktop and mobile |
| `build:desktop` / `build:mobile` | Production build for one app target |
| `build:auth` | Independent auth build into `microfonts/auth/dist` (run from `frontend`) |
| `start` | Serve `dist/*` and pick desktop/mobile by User-Agent |
| `start:auth` | Serve the auth production artifact (port 3002; run from `frontend`) |
| `storybook` | UI kit Storybook on port 6006 (run from `frontend`) |
| `build-storybook` | Build the static UI kit Storybook (run from `frontend`) |

Override the served app with `?app=desktop` or `?app=mobile`, or set `APP_TARGET`.

## Auth remote

Core uses the bundlers' built-in Module Federation V1 plugins in both Rspack and Webpack, without an enhanced federation dependency. Its runtime imports are `auth/client`, `auth/runtime`, `auth/desktop` and `auth/mobile`. The shared v1 API is defined in [`frontend/contracts/auth.ts`](../contracts/auth.ts) and imported only as types; auth implementation code is not a core package dependency.

Core creates one remote client with its HTTP transport. Token access throughout core and auth uses that remote's single store. The remote owns auth translations, its UI kit styles and an internal `UiKitProvider`; core passes its locale and asset URL resolver. React, React DOM and React Router are shared singletons. Auth pages run inside the core router, while profile lookup, onboarding and route composition stay here.

The entry point loads core asynchronously. Remote or startup failures leave an error with a retry button that reloads the page. Core serves no bundled auth fallback.

On each page load, the core server resolves auth while serving the uncached `/runtime-config.js`. In development, `auto` mode first sends a `HEAD` request to `http://localhost:3002/remoteEntry.js`, with a 500 ms timeout. If a JavaScript remote is available there, it is selected. Otherwise, core fetches `PUBLIC_MEDIA_URL/files/bdui/microfrontends/auth/latest.json` with caching disabled, checks manifest version 1 and its release prefix, and returns the immutable versioned `remoteEntry.js` URL. The media base defaults to `http://localhost:8081`.

Production defaults to `published`; explicitly setting `auto` in production also uses published selection without a local probe. `local` mode forces the local URL without falling back. `published` mode uses the latest manifest unless `AUTH_REMOTE_URL` pins a specific remote. In development `auto` mode, the local server still takes priority over that pin.

Build the artifacts independently from `frontend`:

```bash
npm run build
npm run build:auth
```

Run `npm run start:auth` in one terminal. For a local production core server, use another terminal:

```bash
AUTH_REMOTE_URL=http://localhost:3002/remoteEntry.js npm run start
```

To pin a deployed release, use `AUTH_REMOTE_MODE=published` and a URL such as `AUTH_REMOTE_URL=https://cdn.example/auth/releases/v1/remoteEntry.js`. `AUTH_LOCAL_REMOTE_URL` changes the local probe/forced-local URL. Restart the core server after changing `AUTH_*` environment settings; no core rebuild is required. Each page reload re-evaluates availability and, when unpinned, the latest manifest.

Publishing updates the mutable `latest.json` pointer only after verifying a complete versioned release. The pointer is served with `Cache-Control: no-store`; release assets remain immutable, and previous versions stay available for open tabs. Auth uses `publicPath: 'auto'`, so chunks load relative to the actual versioned script URL. There is no `/auth/remoteEntry.js` alias in core. See [auth runtime and deployment details](../microfonts/auth/README.md#runtime-url-and-deployment).

## Settings remote

The independently built [settings microfrontend](../microfonts/settings/README.md)
provides a shared `/settings` page with interface language selection.
Run `npm run dev:settings` from `frontend` alongside core (port 3003).
Use `npm run build:settings` / `npm run start:settings` for its production artifact.
Both core routers load `settings/page` lazily through Module Federation.
Set `SETTINGS_REMOTE_URL` on the core server to select another remote URL.
The default is `http://localhost:3003/remoteEntry.js` in development and
`/microfrontends/settings/remoteEntry.js` in production. Deployment must serve
the remote's complete `dist` at that path or configure a different URL. Deploy
the settings remote that exposes `settings/page` with contract v2 before updating
core. Use an auth release that uses Tanker.

## Translations

The app loads the available locales and the selected locale's catalogs from
`/tanker/*` on the gateway. The selected language code is saved in `localStorage`.
For a new page in core, call `t('pageName.key')` and add the corresponding
translations to the `core` namespace in [Tanker’s PostgreSQL database](../../backend/tanker-service/README.md).
The translation API reads new rows and locales without a backend deployment.

## UI kit

Import reusable UI from the package, and load its CSS once in the app:

```tsx
import { Button, Input, DesktopChatList, MobileChatList } from '@unison-messanger/ui-kit';
import '@unison-messanger/ui-kit/styles.css';
```

To develop components, run `npm run storybook` from `frontend` and open [http://localhost:6006](http://localhost:6006). To update the packaged output while an app dev server is running, use `npm run dev --workspace @unison-messanger/ui-kit` in another terminal from `frontend`.

See the [UI kit README](../ui-kit/README.md) for package build and Storybook commands.

## Env

Copy `.env.example` values into `.env.local`:

- `USE_RSPACK` — `true` for Rspack, `false` for Webpack
- `PUBLIC_API_URL` — gateway origin for auth, users, layouts, and Tanker. Defaults to `http://localhost:4000` (legacy alias `NEXT_PUBLIC_API_URL`).
- `PUBLIC_CHAT_API_URL` — chat origin for HTTP, attachments, and WebSockets. Defaults to `http://localhost:8080` with the default gateway configuration. A deployment that sets only `PUBLIC_API_URL` uses it for both services.

Start the backend with `yarn --cwd backend start` from the repository root.
The browser connects directly to gateway and chat-service. See
[backend setup](../../backend/README.md) for service ports and attachment URL configuration.
`PUBLIC_MEDIA_URL` is the origin for public assets and auth releases.

Auth selection settings are read by the core server:

| Setting | Behavior |
| --- | --- |
| `AUTH_REMOTE_MODE=auto` | Development default: probe local auth first, then use the published source; in production, behaves as `published` |
| `AUTH_REMOTE_MODE=local` | Force the local remote without a published fallback |
| `AUTH_REMOTE_MODE=published` | Production default: skip local probing and select a pin or the latest manifest |
| `AUTH_LOCAL_REMOTE_URL` | Local remote URL; defaults to `http://localhost:3002/remoteEntry.js` |
| `AUTH_REMOTE_URL` | Optional fixed remote URL replacing latest-manifest lookup for the published source; local still wins in development `auto` mode |
| `PUBLIC_MEDIA_URL` | Media proxy base for the published manifest; defaults to `http://localhost:8081` |

Restart core after changing these server settings. Starting/stopping the local auth server or publishing a new latest release takes effect on page reload, without rebuilding core.
