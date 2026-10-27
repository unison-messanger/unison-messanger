# Frontend (SPA)

This is a React SPA with React Router. Bundling is webpack-compatible: **Rspack** or **Webpack**, selected by `USE_RSPACK` in `.env.local`.

There are two app targets with separate bundles and separate layout trees:

- desktop → `src/desktop` → `dist/desktop`
- mobile → `src/mobile` → `dist/mobile`

Each platform owns its markup so layouts can differ:

- `src/desktop/components`, `src/desktop/widgets`, `src/desktop/pages`, `src/desktop/layouts`
- `src/mobile/components`, `src/mobile/widgets`, `src/mobile/pages`, `src/mobile/layouts`

Hooks, API and domain stay in `src/features`, `src/entities`, `src/shared`, and `src/app`. Design-system atoms (`Button`, `Input`, icons) stay in `src/shared/ui`.

## Getting Started

```bash
npm install
npm run dev
```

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
| `start` | Serve `dist/*` and pick desktop/mobile by User-Agent |

Override the served app with `?app=desktop` or `?app=mobile`, or set `APP_TARGET`.

## Env

Copy `.env.example` values into `.env.local`:

- `USE_RSPACK` — `true` for Rspack, `false` for Webpack
- `PUBLIC_API_URL` — users/auth API (legacy alias: `NEXT_PUBLIC_API_URL`)
- `PUBLIC_CHAT_API_URL` — chat API / websocket origin
