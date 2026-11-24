# Frontend agent notes

This is a React SPA, not Next.js.

- Routing: React Router (`react-router`)
- Bundler: Rspack or Webpack, selected by `USE_RSPACK=true/false` in `.env.local`
- Each platform owns its route composition and application adapters:
  - `src/desktop/components`, `src/desktop/widgets`, `src/desktop/pages`, `src/desktop/layouts`
  - `src/mobile/components`, `src/mobile/widgets`, `src/mobile/pages`, `src/mobile/layouts`
- Keep page composition, page-specific markup, and page styles in the app or microfrontend that owns the page. Maintain independent desktop and mobile implementations.
- Build pages with public components from the sibling `../ui-kit` npm package (`@unison-messanger/ui-kit`). Cross-platform components live in `../ui-kit/src/common`, and reusable platform-specific components live in `../ui-kit/src/desktop` and `../ui-kit/src/mobile` with `Desktop` / `Mobile` export prefixes.
- For text rendered directly in composition, import `Text` from `@unison-messanger/ui-kit` and preserve semantic tags with `as`. Pass string presentation props to kit components as usual; use `rows` when a text slot needs truncation.
- Keep `@unison-messanger/ui-kit/styles.css` imported by the app so packaged component styles are included.
- Shared non-UI stays in `src/shared` (i18n, api, lib), `src/features` (hooks/lib/api), `src/entities`, `src/app` (store, providers).
- Install dependencies from `frontend` with `npm install` to link both npm workspaces. Production app builds build the UI kit first; development servers resolve its public entry points to local sources and watch them directly.
- Entries: `src/entries/desktop.tsx` → `@/desktop`, `src/entries/mobile.tsx` → `@/mobile`

Do not reintroduce Next.js APIs (`next/link`, `next/navigation`, `next/image`, App Router files).

Keep core route/data composition and the host viewport/reset stylesheet in the app. UI mechanics such as measurement, transitions, and pointer gestures belong with the kit component.
