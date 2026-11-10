# Unison UI kit

`@unison-messanger/ui-kit` contains the reusable React components, icons, reaction illustrations, and component styles used by the desktop and mobile apps. Platform-specific screens, layouts, widgets, routing, and domain logic remain in `frontend/core`.

## Getting started

Install dependencies from the `frontend` workspace root:

```bash
cd frontend
npm install
npm run build:ui-kit
npm run storybook
```

Open [http://localhost:6006](http://localhost:6006) to browse and develop components in Storybook. Run `npm run build` from `frontend` to build the UI kit followed by both app targets.

## Using the package

Import components through the package entry point and include the stylesheet once in your app:

```tsx
import { Button, Input } from '@unison-messanger/ui-kit';
import '@unison-messanger/ui-kit/styles.css';
```

React and React DOM are peer dependencies supplied by the consuming app. The package build produces ES modules, CommonJS, TypeScript declarations, and the exported `styles.css` in `dist`.

## Scripts

Run these commands from `frontend/ui-kit`:

| Script | Description |
| --- | --- |
| `npm run build` | Build the library and TypeScript declarations into `dist` |
| `npm run dev` | Watch JavaScript, CSS, and TypeScript declarations for changes |
| `npm run lint` | Lint components, stories, and configuration |
| `npm run typecheck` | Check TypeScript without emitting files |
| `npm run storybook` | Start Storybook on port 6006 |
| `npm run build-storybook` | Build the static Storybook into `storybook-static` |

The workspace root also exposes `npm run build:ui-kit`, `npm run storybook`, and `npm run build-storybook`. Any package script can be run there with `npm run <script> --workspace @unison-messanger/ui-kit`.

## Source structure

- `src/common` contains UI shared by desktop and mobile: components, icons,
  assets, styles, configuration, helpers, and Storybook stories.
- `src/desktop` is reserved for components whose markup or behavior is specific
  to desktop.
- `src/mobile` is reserved for components whose markup or behavior is specific
  to mobile.
- `src/index.ts` is the public package entry point; existing package imports stay
  the same when source files are reorganized.

Every UI element, including icons, reaction illustrations, and chat-list atoms,
has its own named directory with exactly two subdirectories:

```text
src/common/Button/
├── src/
│   ├── Button.tsx
│   ├── Button.module.css
│   └── index.ts
└── stories/
    └── index.ts
```

Put the implementation, styles, and typed component exports in `src/`. Put all
stories for the element in `stories/index.ts`; this is a TypeScript CSF module,
so use React's `createElement` for rendered examples instead of JSX. Cover the
element's variants, interactive states, and relevant edge cases there. Storybook
discovers this filename in every platform folder, while the library declaration
build excludes story directories.

Use the same layout under `src/desktop` and `src/mobile` for platform-specific
elements. Shared support directories such as `common/assets`, `common/config`,
`common/lib`, and `common/styles` remain outside component directories. Re-export
components and their prop types from the platform barrel and `src/index.ts`;
consumers continue to import from `@unison-messanger/ui-kit`.

Shared atoms and reusable blocks live in `common`, including typography, avatars,
attachments, reactions, search results, and empty states. Desktop and mobile each
own their presentation of forms, chat lists, chat panes, profiles, and messenger
frames. Platform exports use `Desktop` / `Mobile` prefixes so both versions can
be imported from the package root without naming conflicts.

`frontend/core` contains adapters: it loads data, translates labels, formats domain
values, decides routes, and connects presentation callbacks to application actions.
The UI kit receives display props, callbacks, and React slots. For links, the app
supplies a link element or `renderLink` function, preserving client-side navigation
without adding a router dependency to the library.

The common chat-list elements (`ChatTitle`, `ChatPreviewText`, `ChatTime`, and
`UnreadBadge`) accept presentation props. `ChatTime` receives an ISO `value`
and its formatted text as `children`; the app decides how to format the date.
`UnreadBadge` hides zero and negative counts and displays positive counts in full.

## Development

Add reusable UI and its stories here. Keep app-specific API calls, state, navigation, and desktop/mobile screen composition in `frontend/core`; pass the required data and callbacks through component props.

When developing with the app, run `npm run dev:desktop` or `npm run dev:mobile` from `frontend`. Both Rspack and Webpack resolve the UI kit's public component, phone, and stylesheet imports directly to local sources in development, so component and style changes update automatically without a separate library watcher. Rebuilding the package does not interrupt the app's dev server.

Production app builds build and consume the packaged output in `dist`. Use `npm run dev --workspace @unison-messanger/ui-kit` when another consumer needs the packaged JavaScript, CSS, and declarations to stay current.

## Assets and localization

Components work without a backend: icons use local SVG markup and the logo is bundled.
To load themed assets from your media service, wrap the app in a provider:

```tsx
import { UiKitProvider } from '@unison-messanger/ui-kit';

<UiKitProvider resolveAssetUrl={(key) => `https://media.example.com/files/${key}`}>
  <App />
</UiKitProvider>
```

Pass localized text through props, for example
`<TypingIndicator label={t('messenger.typing')} />`. The kit has no dependency on the app's
translations, store, routing, or API configuration. Phone formatting helpers are available
through `@unison-messanger/ui-kit/phone`.

## Packaging

`npm pack --workspace @unison-messanger/ui-kit` builds a tarball containing the distributable library,
its types, and stylesheet.

`.github/workflows/ui-kit.yaml` checks UI-kit-related pull requests into `main` and
publishes `@unison-messanger/ui-kit` to `https://registry.npmjs.org` after every push to `main`.
Merging a PR into `main` triggers the same push workflow, so it publishes once.
The checks include lint, types, the shared ESLint rule tests, the library build,
and the Storybook build.

Publications are queued to avoid conflicting versions. The first release uses the
version from `package.json`; subsequent releases increment the highest published
stable patch version unless the source manifest specifies a higher version.
Version and repository metadata are changed only in the CI checkout; the workflow
does not commit version bumps. Rerunning a published commit skips publication.
After publishing, CI checks the exact version in the public npm registry every
30 seconds for up to 10 minutes. The publish job holds its queue slot during this
check and reports success only once that version is publicly available. A timeout
or registry error fails the job.

Configure an [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/) for
this GitHub repository and the workflow filename `ui-kit.yaml`. The publish job
uses Node.js 24 and OIDC. For the first publication, or until trusted publishing is
configured, add a GitHub Actions secret named `NPM_TOKEN` containing a granular
npm token with publish access to the `@unison-messanger` scope and bypass 2FA enabled.
The workflow exposes this token only to the publish step.

## Core integration boundary

Reusable markup and component CSS belong in this package. The core app retains:

- authentication, state, API and websocket lifecycles;
- router outlets and route-aware adapters, including `AvatarLink`;
- localized country options and labels in `CountrySelect`;
- message/read-receipt policies, data preparation, and date/size formatting;
- the host document's viewport and base reset in `app/globals.css`.

UI mechanics, such as reaction-menu geometry, long-press handling, composer
measurement, transitions, and the mobile navigation indicator, live with the UI kit.
`Text` is a polymorphic text element: it defaults to `span`, accepts an `as` text
tag, and retains the native attributes for that tag without prescribing typography.
Use `rows={1}` or `rows={2}` to truncate to that many lines with an ellipsis.
Omitting `rows`, or passing a non-positive/non-finite value, leaves text untruncated.
Positive fractional values are rounded down, with a minimum of one line.
