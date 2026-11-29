# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

LG webOS TV client for TVHeadend (Kodi-like UI). It's a Create React App (react-scripts 4, React 16, TypeScript) with Enact Moonstone components. It targets webOS 3–5, so it has to run on old, slow TV browsers. Performance-critical views draw with the Canvas 2D API, not DOM.

## Commands

```sh
npm run start            # CRA dev server in a desktop browser (needs mock config, see below)
npm run build            # production build into build/
npx eslint src           # lint (config in src/.eslintrc, Prettier rules in .prettierrc: 4 spaces, single quotes, width 120)

npm run webos:emu        # build + ares-package (with service/) + install + launch on the "emulator" ares device
npm run webos:tv         # same for the "tv" ares device
npm run inspect:emu      # attach a Web Inspector (also inspect:tv)
npm run webos:emu-rm     # uninstall (also webos:tv-rm)
```

### Tests

```sh
npm run test:ci                  # Jest (CRA, Jest 26) over src/**/*.test.ts, single run
npm test -- EPGData              # watch mode, filtered to matching test files
npm run test:service             # Node's built-in test runner over test/service/*.test.js
```

- App tests live next to the code (`src/**/*.test.ts`). Test pure logic in `models/`, `utils/` and `services/`. `TVHDataService` takes an optional proxy adapter as its second constructor argument, so tests pass a fake instead of mocking `Config`.
- Service tests live in `test/service/`, not `service/`: `ares-package` ships everything in `service/` to the TV. They call the handlers directly with a fake `{ payload, respond }` message.
- Canvas components aren't unit tested (jsdom has no canvas); pull logic out into pure functions if it needs coverage.
- `service/` runs on the TV's Node, which is very old on webOS 3. Match the existing style there (`var`, `function` callbacks) and avoid newer APIs like `Buffer.from`.

On Node 17+, `npm run build` fails with `ERR_OSSL_EVP_UNSUPPORTED` (react-scripts 4 uses webpack 4). Prefix the command with `NODE_OPTIONS=--openssl-legacy-provider`.

The `webos:*` scripts need the webOS CLI (`ares-*`) and ares devices named `emulator` and `tv`. The `.ipk` file name comes from `public/appinfo.json`'s version.

### Releases

Releases are automated. Run `npm version X.Y.Z` (or `X.Y.Z-rc.N` for a pre-release) on a clean working tree, then `git push --follow-tags`. Never edit the version by hand.

- `preversion` runs `scripts/check-release.js`, which fails if the four version fields differ or if the mock adapters or mock timestamp are active, and then runs both test suites.
- `version` (`scripts/sync-version.js`) copies the `package.json` version into `public/appinfo.json` and `service/package.json`. npm updates `package-lock.json`. webOS only accepts `X.Y.Z`, so `appinfo.json` gets pre-release versions without the suffix.
- `.npmrc` makes npm commit `[Release] X.Y.Z` and tag `vX.Y.Z`.
- Pushing a `vX.Y.Z` or `vX.Y.Z-*` tag runs `.github/workflows/release.yml`. It checks the tag against the versions, tests, builds, packages into `dist/`, writes the Homebrew Channel manifest with the ipk's sha256 (`scripts/gen-manifest.js`) and publishes a GitHub release. Tags with a suffix become pre-releases.
- The old tags (`0.8.x`, `0.9.x-draft`) have no `v` and don't trigger the workflow.

### Running in a desktop browser (no webOS)

Two switch points:
- In `src/config/Config.ts`, comment out the prod adapters and enable the `Mock*` adapters from `src/mock/`. The mock adapters serve the JSON fixtures in `src/mock/`.
- In `EPGUtils.getNow()` (`src/utils/EPGUtils.ts`), return the mock timestamp `1607462851000` so the fixture EPG data counts as "now".

Revert both before you build for a TV.

## Architecture

The app has two deployable parts, which are packaged together into one `.ipk`:

1. **Web app** (`src/`, app id `com.willinux.tvh.app`). This is the React UI.
2. **JS service** (`service/`, service id `com.willinux.tvh.app.proxy`). This is a Node `webos-service` that runs on the TV. It registers these Luna methods:
   - `proxy` (`httpproxyhandler.js`): makes all HTTP calls to the TVHeadend server, including basic and digest auth (md5 and sha256). The browser can't make these calls directly because of CORS.
   - `fileIO` (`filehandler.js`): reads and writes files on disk, which the app uses for the EPG cache.
   - `ping`: answers a readiness check.

### Adapter layer (`src/luna/`, `src/mock/`, `src/config/Config.ts`)

All platform access goes through three adapter interfaces, which are typed in `src/luna/types.d.ts`:
- `LunaServiceAdapter` handles system Luna calls such as locale, device info, network status and toasts.
- `HttpProxyServiceAdapter` makes HTTP calls through the service's `proxy` method.
- `FileServiceAdapter` reads and writes files through the service's `fileIO` method.

`Config.ts` picks the real or mock implementation of each adapter. Services read their adapters from `Config` rather than importing them directly. Any new platform call needs both a real implementation and a mock one.

### Data flow

- `services/TVHDataService.ts` wraps the TVHeadend API ([API docs](https://github.com/dave-p/TVH-API-docs/wiki)). It handles readiness polling for the Luna service, the network and the proxy, then the M3U channel list, the EPG, recordings, DVR config and record actions. It is built from the settings in `localStorage` (`utils/StorageHelper.ts`).
- `App.tsx` `reloadData()` is the startup sequence: await readiness → locale → device info → M3U channels → preload logos → EPG (async callback) → upcoming recordings (async callback). Animations are turned off on webOS ≤3 for performance.
- `services/EPGCacheService.ts` and `utils/EPGCache.ts` merge a cached EPG file, written through `fileIO`, with fresh data. This keeps past events (up to two days back) visible.
- `models/EPGData` is one mutable shared instance in context. It holds `EPGChannel` → `EPGEvent` and recordings. Callbacks mutate these objects by reference and then call `epgData.updateChannels(...)`.

### UI

- `AppContext.tsx` holds all global state: view state, menu, the `TVHDataService` instance, `epgData`, the image cache, the current channel index, visibility, the auth token and the animations flag. There is no router; `AppViewState` decides which top-level view renders.
- `components/TV.tsx` hosts the `<video>` player and the overlays: `ChannelList`, `ChannelInfo`, `TVGuide` (EPG) and `ChannelHeader`. These overlays, plus `RecordingList`, render to `<canvas>` using `utils/CanvasUtils.ts` and `models/Rect.ts`.
- Input comes from the remote's `keyCode` values, handled in each component's `onKeyDown`. Each code has a keyboard fallback for desktop testing:

  | Remote key | Code | Keyboard fallback |
  | --- | --- | --- |
  | Red | 403 | — |
  | Green (menu) | 404 | `g` |
  | Yellow | 405 | — |
  | Blue (EPG) | 406 | — |
  | Back | 461 | `b` |

  Components call `stopPropagation` to claim a key.
