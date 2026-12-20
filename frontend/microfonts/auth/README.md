# Auth microfrontend

Auth is an independently built and served Module Federation remote. It owns desktop/mobile login pages, phone and OTP steps, country selection, saved login progress, access token storage, refresh and logout. Core loads its modules at runtime rather than bundling auth sources.

The production artifact is the complete `frontend/microfonts/auth/dist` directory: `remoteEntry.js` plus its JavaScript, CSS, fonts and other assets. Both Rspack and Webpack use their built-in Module Federation V1 plugins; no enhanced federation dependency is required. Select the bundler with `USE_RSPACK=true` or `USE_RSPACK=false` in this workspace's environment.

## Development

Install dependencies once from `frontend`:

```bash
cd frontend
npm install
```

For normal frontend development, keep the backend media service running and start only core:

```bash
npm run dev
# Or: npm run dev:mobile
```

Core runs at [http://localhost:3000](http://localhost:3000). Its default development mode is `AUTH_REMOTE_MODE=auto`: on every page load, the core server checks [http://localhost:3002/remoteEntry.js](http://localhost:3002/remoteEntry.js) with a `HEAD` request and a 500 ms timeout. If a JavaScript remote is unavailable or the request times out, core selects the latest published version through the media service.

To work on auth, start its separate dev server in a second terminal from `frontend`:

```bash
npm run dev:auth
```

Reload the page to use the local remote. Stop auth's dev server and reload to use the published release again. Neither switch requires rebuilding or restarting core. This checkout's local configuration uses `auto` without a fixed release pin. Both build/dev scripts build the UI kit before invoking the selected bundler.

## Build and serve

Run these from `frontend` to build the two artifacts independently:

```bash
npm run build
npm run build:auth
```

`build` produces only core's desktop/mobile bundles. `build:auth` produces only the auth remote. Serve the auth production artifact in one terminal:

```bash
npm run start:auth
```

Serve core in another terminal with an explicit URL for the local auth server:

```bash
AUTH_REMOTE_URL=http://localhost:3002/remoteEntry.js npm run start
```

The auth workspace also supports `npm run dev`, `npm run build` and `npm run start` directly from `frontend/microfonts/auth`. Its server defaults to port 3002 and accepts `HOST`/`PORT` overrides.

## Publish to media storage

From `frontend`, preview or publish a new release using the media service's existing S3 settings:

```bash
npm run publish:auth -- --dry-run
npm run publish:auth -- --release v1
```

Both commands build auth first. The publisher reads `backend/media-service/.env`; environment variables take precedence. Go 1.24 or newer must be available on `PATH` or at `/usr/local/go/bin/go`. The dry run prints the complete upload plan without contacting S3. Omitting `--release` creates a name from the UTC timestamp and artifact content hash.

Publication uses a new `bdui/microfrontends/auth/releases/<release>/` prefix, rejects existing releases, preserves previous releases and uploads `remoteEntry.js` after its assets. After every release object passes verification, the publisher atomically replaces `bdui/microfrontends/auth/latest.json` with its versioned release manifest. Asset upload or verification failures leave the previous pointer active. The JSON result includes both the release's media proxy `remoteUrl` and `latestManifestUrl`. The bucket's existing private access policy stays in place. Source maps are published by default alongside their JavaScript and CSS so the build's `sourceMappingURL` links resolve through the media service. Use `--include-source-maps=false` to omit them explicitly.

To activate an already uploaded release without uploading or changing any release objects, use a matching local `dist` and an explicit release name from the media service directory:

```bash
go run ./cmd/publish-auth \
  --dist /absolute/path/to/frontend/microfonts/auth/dist \
  --release existing-release-name --promote-existing
```

This verifies every existing object's size, content type, cache policy and SHA-256 metadata against the local build before updating `latest.json`. A missing or mismatched object stops activation. Add `--dry-run` to inspect the plan and manifest without contacting S3. For an older release published without source maps, also pass `--include-source-maps=false`. Existing releases are not backfilled; publish a new release to make source maps available.

The deployed release is recorded in [`deployment.json`](./deployment.json). This checkout's `frontend/core/.env.local` uses `AUTH_REMOTE_MODE=auto` without a fixed release pin. Run the backend media service as usual, then run only `npm run dev` for the frontend. When no local auth server is available, core resolves `latest.json` and the media service serves that complete version from S3 under `/files/bdui/microfrontends/auth/releases/`.

To work on auth locally, run `npm run dev:auth` and reload the page; stop the server and reload to return to published auth. Updating `latest.json` selects the new published release on the next page load without a core configuration change. Set `AUTH_REMOTE_MODE=published` with `AUTH_REMOTE_URL` only when deliberately pinning a version, then restart core.

## Integration

One `unison_auth` container exposes:

| Remote module | Exports |
| --- | --- |
| `auth/client` | `createAuthClient`, token store functions and `AUTH_CONTRACT_VERSION` |
| `auth/runtime` | `AuthProvider` |
| `auth/desktop` | `DesktopLoginPage`, `DesktopLoginForm` |
| `auth/mobile` | `MobileLoginPage`, `MobileLoginForm` |

The stable v1 boundary is defined in [`frontend/contracts/auth.ts`](../../contracts/auth.ts). Both sides import these contracts as types only; core's ambient declarations describe the remote modules without a runtime dependency on the auth workspace. Changes released against v1 must remain compatible with existing hosts.

Core creates one client with `createAuthClient(apiRequest)` so requests retain its API URL, cookie credentials, timeout and error handling. Its provider supplies that client, the locale, `resolveAuthenticatedLandingPath` and the asset URL resolver. Login pages use core's React Router. Profile lookup, onboarding and route composition stay in core.

On entering a step, Auth loads its published presentation from `GET /bdui/layout/auth-step?type=phone|otp&locale=<locale>&schemaVersion=1`. Gateway reads the current auth publication from layout-constructor. Auth gets titles, fields, loading labels and errors from `GET /tanker/translations/auth/<locale>`. The published layout provides control keys, branding and media. Auth can render the published text during a Tanker outage or build the step from Tanker if the publication fails. The browser formats localized country names with `Intl.DisplayNames`.

Auth builds its own UI kit styles and wraps its runtime in `UiKitProvider` using the host's asset URL resolver. React, React DOM and React Router are shared singletons. Auth keeps its UI kit private to the remote.

Client functions and both platforms use one remote token store, retaining the existing `unison.auth.accessToken` and `unison.auth.flow` session storage keys. A reload in the same tab restores the step, phone, country and resend deadline before requesting the needed layout. Entered OTP digits are kept in memory. Core imports the same token functions from `auth/client` for requests outside React. Auth has no runtime imports from core.

Core's asynchronous bootstrap displays an initial loading state. If remote loading or startup fails, it shows an error and a retry button that reloads the page. The core server has no bundled auth fallback. Source selection happens on each page load through the server-generated `/runtime-config.js`; auth's context and token store then come from the one selected container for that page.

## Runtime URL and deployment

Core resolves auth at runtime while serving `/runtime-config.js`, which the HTML loads before application code. The configuration and published latest manifest are served with caching disabled. Selection settings are:

| Setting | Behavior |
| --- | --- |
| `AUTH_REMOTE_MODE=auto` | Development default: select an available local remote, otherwise the published source; production treats `auto` as `published` |
| `AUTH_REMOTE_MODE=local` | Force the local URL without falling back to a published release |
| `AUTH_REMOTE_MODE=published` | Production default: skip local probing and use a fixed pin or latest manifest |
| `AUTH_LOCAL_REMOTE_URL` | Local probe/forced-local URL; defaults to `http://localhost:3002/remoteEntry.js` |
| `AUTH_REMOTE_URL` | Optional fixed `remoteEntry.js` URL for the published source; replaces manifest lookup, but does not override an available local server in development `auto` mode |
| `PUBLIC_MEDIA_URL` | Base URL of the S3-backed media proxy; defaults to `http://localhost:8081` |

In development `auto` mode, the core server probes the local remote with a `HEAD` request and a 500 ms timeout on every page load. If the probe fails, it fetches `PUBLIC_MEDIA_URL/files/bdui/microfrontends/auth/latest.json` using `cache: no-store`. A valid manifest has `version: 1` and a canonical `bdui/microfrontends/auth/releases/<release>/` prefix. Core constructs the versioned script URL from that prefix and the configured media base; it does not load JavaScript through a mutable alias or redirect.

To pin a release explicitly, run core from `frontend`, for example:

```bash
AUTH_REMOTE_MODE=published AUTH_REMOTE_URL=https://cdn.example/auth/releases/v1/remoteEntry.js npm run start
```

Changing server environment settings requires restarting core, without rebuilding it. Starting or stopping the local auth server, or updating an unpinned `latest.json`, takes effect on page reload without a core restart. Core's CSP permits the configured local and published origins required by the selection mode.

Auth uses `publicPath: 'auto'`, so chunks and assets load relative to the selected versioned `remoteEntry.js`. The core server serves neither the auth artifact nor a default `/auth/remoteEntry.js` alias. The backend media service must be reachable when resolving a published release through its proxy.

Publish assets into a unique versioned directory, then publish `remoteEntry.js`, verify the complete release and replace `latest.json` atomically. The pointer is mutable and uses `Cache-Control: no-store`; release assets are immutable. Retain old release keys and hashed assets for open tabs. A latest-pointer update changes newly loaded pages only; existing tabs keep their selected container until refreshed. Roll back by promoting a previous verified release or by pinning its versioned URL.

## Checks

Run these from `frontend`:

```bash
npm run typecheck --workspace @unison-messanger/auth
npm run lint --workspace @unison-messanger/auth
npm run test --workspace @unison-messanger/auth
```

The frontend root `typecheck`, `lint` and `test` commands include this workspace.

## Continuous publication

The `Auth microfrontend` GitHub Actions workflow in [`.github/workflows/auth.yaml`](../../../.github/workflows/auth.yaml) checks and publishes auth on pushes to `main`, including merged pull requests. Closing an unmerged PR does not publish. The workflow can also be started manually with **Run workflow** on `main`.

Configure these repository Actions variables and secrets before enabling publication:

| Setting | Kind | Value |
| --- | --- | --- |
| `S3_ENDPOINT` | Variable | Existing media storage S3 endpoint |
| `S3_REGION` | Variable | Existing bucket's region |
| `S3_BUCKET_NAME` | Variable | Existing media storage bucket name |
| `S3_ACCESS_KEY_ID` | Secret | Media storage access key ID |
| `S3_SECRET_ACCESS_KEY` | Secret | Media storage secret access key |

Optionally set the repository Actions variable `MEDIA_PUBLIC_URL` to the deployed media proxy's base URL. If unset, release metadata uses `http://localhost:8081`; this value does not change the S3 upload destination. Credentials are supplied only to the publication step and are never written into an environment file or release artifact.

The workflow checks out the current `main` commit when its queued job starts, runs auth type checking, linting, tests and publisher/media proxy tests, and builds auth once. Each release is named `<main SHA>-<run ID>-<run attempt>`, so rerunning a job creates a new release without replacing previous release assets. Publication runs share a queue and do not cancel an active upload. The job summary records the release prefix, file count and byte count; the JSON publication metadata is retained as a workflow artifact for 30 days.
