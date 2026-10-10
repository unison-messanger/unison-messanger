# Frontend agent notes

This is a React SPA, not Next.js.

- Routing: React Router (`react-router`)
- Bundler: Rspack or Webpack, selected by `USE_RSPACK=true/false` in `.env.local`
- Each platform owns its markup:
  - `src/desktop/components`, `src/desktop/widgets`, `src/desktop/pages`, `src/desktop/layouts`
  - `src/mobile/components`, `src/mobile/widgets`, `src/mobile/pages`, `src/mobile/layouts`
- Do not share screen UI between platforms. Copy the folder and change desktop/mobile independently.
- Shared non-UI stays in `src/shared` (atoms, i18n, api), `src/features` (hooks/lib/api), `src/entities`, `src/app` (store, providers).
- Entries: `src/entries/desktop.tsx` → `@/desktop`, `src/entries/mobile.tsx` → `@/mobile`

Do not reintroduce Next.js APIs (`next/link`, `next/navigation`, `next/image`, App Router files).
