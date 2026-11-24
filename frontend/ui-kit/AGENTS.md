# UI kit source conventions

Apply these rules when adding or changing UI kit elements.

## Component placement

- Put reusable elements shared by both platforms in `src/common`.
- Use `src/desktop` or `src/mobile` only when an element has a platform-specific
  implementation or behavior.
- Keep whole-page composition, markup, styles, and application logic in the app
  or microfrontend that owns the page. UI kit components accept presentation
  data and callbacks as props.
- Give every UI element its own named directory directly under its platform
  folder. This includes icons, reaction illustrations, and chat-list atoms.
- Shared support directories such as `common/assets`, `common/config`,
  `common/lib`, and `common/styles` do not follow the component layout.

## Text rendering

- Render all typography through `common/Text/src`, including every heading,
  paragraph, label, caption, timestamp, counter, output, decorative text glyph,
  and SVG text/title. Preserve the semantic element with `as` and pass its native
  attributes, such as `htmlFor` or `dateTime`. Apply the same rule in stories.
- Use `rows` for text truncation instead of repeating line-clamp or ellipsis CSS.
  Leave long-form content unrestricted unless the design calls for truncation.
- Keep layout wrappers, icon containers, animation shapes, and form controls
  native. Components with arbitrary ReactNode slots must preserve those children;
  wrap only actual text, not an entire slot containing other elements.
- The shared ESLint rule enforces Text for native typography and direct text
  children. Do not suppress it to add native headings or text nodes.
- Text inherits typography by default. Keep specific fonts, colors, margins, and
  other visual rules in the owning component's stylesheet. Its base reset has
  zero specificity so that these rules can override it.

## Required element layout

Each element directory has exactly two subdirectories, `src` and `stories`:

```text
src/common/ElementName/
├── src/
│   ├── ElementName.tsx
│   ├── ElementName.module.css
│   └── index.ts
└── stories/
    └── index.ts
```

- Keep the element implementation, its styles, and its `index.ts` export barrel
  inside `src`. Omit a stylesheet if the element does not need one.
- Keep every story for that element in `stories/index.ts`. The filename is
  required: do not use `index.tsx` or a separate `*.stories.tsx` file.
- `stories/index.ts` is a typed CSF module. TypeScript `.ts` files cannot contain
  JSX; use React's `createElement` for render functions and wrapper components.
- Import the element in its stories from `../src`. Include useful variants,
  interactive states, and edge cases for the element in this one story module.
- Storybook discovers `src/**/stories/index.ts` through the custom CSF indexer
  in `.storybook/main.ts`; keep that indexer when changing Storybook configuration.
  The declaration build must exclude `src/**/stories/**`.

## Public API

- Export the component and its public prop types from its `src/index.ts`.
- Re-export public elements through the relevant platform barrel and
  `src/index.ts`. Preserve existing names and TypeScript signatures when moving
  files, so application imports from `@unison-messanger/ui-kit` remain stable.
- Do not export stories through component, platform, or package entry points.
- Keep package exports and build entry paths aligned when source locations
  change. Verify type checking, lint, the package build, and the Storybook build
  after a structural change.
