# Frontend (SPA)

This is a React SPA with React Router. Bundling is webpack-compatible: **Rspack** or **Webpack**, selected by `USE_RSPACK` in `.env.local`.

There are two app targets with separate bundles and separate layout trees:

- desktop → `src/desktop` → `dist/desktop`
- mobile → `src/mobile` → `dist/mobile`

Each platform owns its route composition and application adapters:

- `src/desktop/components`, `src/desktop/widgets`, `src/desktop/pages`, `src/desktop/layouts`
- `src/mobile/components`, `src/mobile/widgets`, `src/mobile/pages`, `src/mobile/layouts`

Hooks, API and domain stay in `src/features`, `src/entities`, `src/shared`, and `src/app`. Reusable UI components, icons, and design-system styles live in the sibling [`@unison-messanger/ui-kit`](../ui-kit/README.md) npm package. Platform-specific presentation lives in `ui-kit/src/desktop` and `ui-kit/src/mobile`; this app supplies data, translations, routing, and callbacks. Page/router composition stays here.

## Getting Started

Install dependencies from the `frontend` workspace root:

```bash
cd frontend
npm install
npm run dev
```

The workspaces link `@unison-messanger/ui-kit` into the app. App build and dev commands build the UI kit before invoking Rspack or Webpack. The same commands also work from `frontend/core` after the workspace install.

Open [http://localhost:3000](http://localhost:3000) for the desktop app.

```bash
npm run dev:mobile
```

Open [http://localhost:3001](http://localhost:3001) for the mobile app.

## Scripts

| Script | Description |
| --- | --- |
| `dev` / `dev:desktop` | Desktop dev server (port 3000) |
| `dev:mobile` | Mobile dev server (port 3001) |
| `dev:lan` | Desktop dev server on `192.168.1.102:3000` |
| `build` | Production builds for desktop and mobile |
| `build:desktop` / `build:mobile` | Production build for one app target |
| `start` | Serve `dist/*` and pick desktop/mobile by User-Agent |
| `storybook` | UI kit Storybook on port 6006 (run from `frontend`) |
| `build-storybook` | Build the static UI kit Storybook (run from `frontend`) |

Override the served app with `?app=desktop` or `?app=mobile`, or set `APP_TARGET`.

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
- `PUBLIC_API_URL` — users/auth API (legacy alias: `NEXT_PUBLIC_API_URL`)
- `PUBLIC_CHAT_API_URL` — chat API / websocket origin
