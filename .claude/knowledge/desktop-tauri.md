# Desktop — Tauri, the bundled server, logs, updates, CSP

Read this for: anything that only reproduces in the built/installed app, Tauri commands, the packaged
database, code signing, the updater, or CSP.

## Two servers, two databases

| Context             | Port     | Database            |
| ------------------- | -------- | ------------------- |
| `npm run dev`       | **3008** | repo-local `dev.db` |
| Built/installed app | **3009** | `$APPDATA/app.db`   |

The bundled Next server is spawned by `src-tauri/src/lib.rs::spawn_bundled_next_server`. The ports never
collide, so both can run at once — and then `curl localhost:3008` and `curl localhost:3009` return **different
job/resume data**. Never assume a request to one reflects the other's state.

`$APPDATA` per OS (bundle id `com.resumebuilder.dev`):

- macOS `~/Library/Application Support/com.resumebuilder.dev`
- Windows `%APPDATA%\com.resumebuilder.dev`
- Linux `~/.config/com.resumebuilder.dev`

## Debugging an installed-app-only bug

The built app has no attached terminal, so a bug that only appears "after build" (a button that's disabled,
an action that silently does nothing) must be diagnosed from log files. **Read both before speculating.**

- `$APPDATA/logs/server.log` — stdout+stderr of the bundled Next server: Server Action errors, Prisma errors,
  unhandled server exceptions. **Truncated fresh on every launch.**
- `$APPDATA/logs/client.log` — JSON-lines mirror of every `logger.*()` call from client code
  (`src/lib/logger.ts`) — the same errors browser devtools would show. **Appended across launches, no
  rotation.**

## Schema migration for installed apps

App updates replace the bundled template DB but **never touch a user's existing `$APPDATA/app.db`**. So on
every launch `sync_database_schema` (`src-tauri/src/lib.rs`) runs `scripts/migrate-app-db.mjs` against the
bundled `app-template.db` to ALTER the user's `app.db` onto the current schema. Harmless no-op once current.

**This is what carries a `prisma/schema.prisma` change forward for existing installs** — `npm run db:push`
only updates `dev.db`. Adding a column without updating the migration script ships a broken update.

## macOS quarantine

Local builds, `build.yml`, `canary.yml` and secretless forks are ad-hoc signed (`signingIdentity: "-"`);
`release.yml` signs with Developer ID and notarizes (see "Release signing" below). An ad-hoc build propagates
`com.apple.quarantine` from the running app to every file it writes — including the bundle the updater extracts on `downloadAndInstall()`.
Left alone, the updated app launches as "damaged" and forces a manual reinstall.

`clear_quarantine` (`src-tauri/src/lib.rs`) runs `xattr -dr com.apple.quarantine` on the app's own `.app`
bundle. It is called once at launch and again from `src/hooks/useAppUpdater.ts` immediately after an update
installs. No-op on non-macOS.

## The updater's `Finished` event fires before install is done

`tauri-plugin-updater`'s `downloadAndInstall(onEvent)` reports `Finished` when the **download** stream ends
— not when the app is actually installed. The install (gunzip + untar the whole bundle, `rename` the old
`.app` aside, `rename` the new one into place) runs afterwards, still inside the same `await`. The bundled
app is 442 MB, so that extract alone takes tens of seconds. `useAppUpdater.ts` tracks this with a distinct
`installing` state between `Finished` and the `await` actually resolving — **never** treat `Finished` as
"safe to relaunch". `UpdatePrompt.tsx` only offers the Restart button once `status === "ready"`, which is
set after `downloadAndInstall()` returns and `clear_quarantine` has run. Getting this wrong is why updates
used to "succeed" and silently leave the app on the old version — relaunching mid-extract exec's back into
whichever bundle happened to be on disk at that instant.

## Updater logging

Both sides now log every step — before this, a failed update left literally no trace anywhere, which is why
past fixes were guesses:

- JS: `useAppUpdater.ts` logs through `src/lib/logger.ts` (tag `updater`) into `$APPDATA/logs/client.log` —
  check start/result, download start (with size), install finish, quarantine-clear result, every error.
- Rust: `tauri_plugin_log` is registered in `lib.rs` with a `LogDir` target (`file_name: "rust"`), which
  captures `tauri-plugin-updater`'s own internal `log::` calls (e.g. the admin-privileges AppleScript
  branch, install IO errors) that were previously discarded. Written to the OS log dir, **not**
  `$APPDATA/logs`: `~/Library/Logs/<bundle id>/rust.log` on macOS, `%LOCALAPPDATA%\<bundle id>\logs\` on
  Windows, `$XDG_DATA_HOME/<bundle id>/logs/` on Linux.

## DMG/installer fallback

`download_installer(version)` (`src-tauri/src/lib.rs`) is the manual escape hatch: queries the GitHub API
for the named release's assets (rather than reconstructing the filename — a bundler naming change can't
silently 404 this), downloads the platform-matching one to `std::env::temp_dir()`, strips quarantine on
macOS, and opens it via `tauri_plugin_opener` (mounts the DMG, runs the NSIS installer, or reveals the
AppImage). `useAppUpdater.ts`'s `downloadInstaller()` wraps this and then `exit(0)`s so the old copy isn't
still holding port 3009 when the user replaces it. Wired into `UpdatePrompt` (secondary action on
`available`, primary on `error`) and Settings (next to "Check for Updates", shown only when a newer
version is known).

## Local update testing

`npm run test:local-update` (`scripts/test-local-update.sh`) is the fastest way to exercise the race above —
no CI, no cut release. It builds the app twice under a throwaway `com.resumebuilder.localtest` identifier
(isolated from real `$APPDATA`, but still binds the real port 3009 — quit any running Udaan/Udaan Canary
first): once at the current version with its updater endpoint pointed at a local `python3 -m http.server`,
and once one version up as the signed payload that server serves. A plain `http://` endpoint needs
`dangerousInsecureTransportProtocol: true` in the overlay config — without it `tauri-plugin-updater` rejects
the endpoint during plugin init and the app fails to open a window at all, silently, unless launched from a
terminal that shows stderr (this cost real debugging time before the flag was added).

## Canary channel

Push to the `canary` branch and `.github/workflows/canary.yml` builds "Udaan Canary" — a separate app that
installs alongside the real one, for exercising the self-update path (including the trap above) against a
real GitHub release — not a local server, so this also covers platforms other than macOS aarch64 — without
touching the live install/DB:

- **Separate everything except code**: `src-tauri/canary.conf.json` (merged via `--config`, same pattern
  `windows-signing.conf.json` uses in `release.yml`) overrides only `productName` → "Udaan Canary",
  `identifier` → `com.resumebuilder.canary`, and `plugins.updater.endpoints`. Different identifier means a
  different `$APPDATA` (own `app.db`, own logs) — a canary bug can't touch real data.
- **Version**: the workflow computes `<package.json version>-canary.<run number>` and patches it into
  `canary.conf.json` before building. Semver prerelease ordering makes each push a valid update over the
  last (`…canary.2 > …canary.1`) while staying below the real release version (irrelevant anyway — it's a
  separate app with a separate endpoint).
- **Distribution**: a single moving `canary` tag/release (deleted and recreated every run) at
  `releases/download/canary/update.json` — the endpoint canary.conf.json points at. Can't use
  `releases/latest/download/` the way the real endpoint does, since GitHub's "latest" skips prereleases and
  this release is marked `prerelease: true`.
- **Known ceilings, left as-is**: canary shares stable's keychain service name (`keychain.rs`'s
  `SERVICE_NAME`), so it reads the same encrypted API keys — convenient, and safe since the key is only
  read, never rotated, when one already exists. Port 3009 is hardcoded (`lib.rs`), so canary and stable
  can't run at the same time.

## Single instance

- **`tauri-plugin-single-instance` is intentionally absent.** Without it, on Windows/Linux the launch spawns a
  second process (which loses the port-3009 race and exits, per the section above) instead of focusing the
  first. Don't add it without testing the updater's restart path end to end:
  `restart()` starts the new process while the old one still holds the single-instance lock.

## Rust sources (`src-tauri/src/`)

| File            | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `main.rs`       | Binary entry point.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `lib.rs`        | App setup — `spawn_bundled_next_server`, `sync_database_schema`, `clear_quarantine`. On restart (e.g. after an update install), it kills the old bundled-server child and `.wait()`s for it before a new one spawns — without the wait, the new instance's bind can race a still-open port-3009 socket and the app exits before its window appears.                                                                                                                                                                                                          |
| `keychain.rs`   | OS keychain access (`keyring`) for the per-install master key behind encrypted API-key storage — see [llm-runtime.md](llm-runtime.md).                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `mcp_server.rs` | Hosts the MCP server process (client side: `src/lib/mcpServer.ts`, `src/store/mcpServerStore.ts`). Autostart checks for a stranger already bound to the MCP port (a leftover child from a prior instance whose `RunEvent::Exit` cleanup was skipped) before spawning, verifies the new child is still alive after the readiness probe passes, and gives first-launch-after-update a longer timeout for Gatekeeper's scan of the freshly-extracted Node binary. Autostart failures surface as a notification instead of being dropped silently in the logger. |

## Build scripts

- `scripts/prepareTauriServer.mjs` (`npm run prepare:tauri-server`) — stages the standalone Next server into
  the bundle. On Linux it also recursively strips musl-libc native binaries (any `node_modules` dir whose name
  contains `musl`, e.g. `@img/sharp-linuxmusl-x64`, llm-core's rolldown) from the bundled output — `ldd`
  chokes on a musl-linked binary and aborts `linuxdeploy`. This must run _after_ `bundleMcpServer()`, which
  re-copies llm-core's real (symlink-dereferenced) directory and would otherwise reintroduce the stripped file.
- `scripts/migrate-app-db.mjs` — the launch-time migration above.
- `npm run build:mcp` (`tsup.mcp.config.ts`) — bundles the MCP server; part of `prebuild`.

Per-target builds: `desktop:build:mac`, `:mac:x64`, `:mac:universal`, `:windows`, `:linux`.

**Never cross-build the bundled server.** `node-bin/node`, better-sqlite3 and sharp/libvips in
`resources/next` are build-host-arch binaries (npm installs host prebuilds; the Node download follows
`os.arch()`), so `:mac:x64` on Apple Silicon ships an Intel app whose server can't start.
`prepareTauriServer.mjs` throws when `TAURI_ENV_ARCH` doesn't match the host; `release.yml` runs the x86_64
leg on an Intel runner (`matrix.runner`). `:mac:universal` isn't guarded and has the same problem.

## Release signing (macOS)

Tauri signs the app binary but not the Mach-O files under `resources/next`, and notarization rejects those
unsigned. With a real `APPLE_SIGNING_IDENTITY`, `release.yml` runs `npm run build && npm run
prepare:tauri-server` itself, `codesign`s every Mach-O there with hardened runtime and
`src-tauri/node.entitlements` (`allow-jit` + `allow-unsigned-executable-memory`, for V8), then runs Tauri with
`--config macos-presigned.conf.json` to blank `beforeBuildCommand` — the prepare script `rm`s `resources/next`
first, so letting Tauri rerun it silently throws the signatures away. The same step re-signs
`resources/cloudflared/cloudflared` (Cloudflare signs it with their Team ID; hardened runtime, no entitlements
— Go needs no JIT). The prepare script downloads that binary from a pinned cloudflared release and checks a
hardcoded SHA-256 per OS/arch; bumping the version means updating `CLOUDFLARED_ASSETS` too. Take each digest from the GitHub API's per-asset `digest` field, never the "SHA256
Checksums" block in the release notes: for 2026.12.0 the notes' darwin `.tgz` values don't match the files. Notarization secrets reach Tauri only
via `$GITHUB_ENV` when non-empty: a blank-but-set `APPLE_ID` would make Tauri attempt notarization on forks.
Secret names and setup: `docs/DISTRIBUTION.md`.
`npm run tauri` wraps the Tauri CLI with `dotenv-cli -e .env`, so Tauri commands get repo env vars.

**Windows paths.** Start the bundled Node through `NODE_EXE`, `bundled_resource_dir()` and `hidden_command()` in
`lib.rs`: the file is `node.exe` there, Tauri's resource path carries a `\\?\` prefix that Node can't run a script
from, and a plain `Command` opens a console window that kills the server when closed. Not yet tried on a real
Windows PC (2026-12).

**Stopping the servers.** `stop_servers()` in `lib.rs` kills and waits for the Next, MCP and tunnel processes. It runs on
`RunEvent::Exit` and, through a resource dropped by Tauri's `cleanup_before_exit()`, right before the Windows updater
starts the installer: the updater calls `process::exit` there, so `RunEvent::Exit` never fires. A new child process
must be added to it, or it keeps its files locked and its port taken during an update.
`node.exe` started by a connected assistant (`udaan-mcp.cmd`) or left by a second Udaan window is not our child, so
`src-tauri/installer-hooks.nsh` (`NSIS_HOOK_PREINSTALL`) stops everything running from the install's `resources`
folder before files are copied (it first runs the template's own "Udaan is running" check, so Cancel stops nothing).
The hook ships in the new installer, so it also helps updates started from older versions. The assistant loses its
Udaan tools until it reconnects. Not yet compiled or run on Windows (2026-12): run `build.yml` by hand to compile it
and get a test installer, because `canary.yml` builds macOS only.

**Windows users on v2.1.0 or older** probably need a manual download: read from the code (not tried on a PC), those
versions don't start far enough to update themselves.

## Content Security Policy and Host check

`src/proxy.ts` also refuses (403) any `Host` other than `127.0.0.1` or `localhost`: without it a website can point
its own domain at this machine (DNS rebinding) and call every Server Action. Its `matcher` must stay anchored, since a
path the matcher skips skips the check. A missing `Host` is allowed: `next/image` fetches `/logo.png` through the
proxy with no headers, and browsers always send one.

`src/proxy.ts` — **not** `next.config.ts`'s `headers()` — sets a per-request CSP with a fresh nonce. The App
Router needs `script-src` to allow its own inline RSC/hydration scripts, and a nonce permits that without
`'unsafe-inline'`. See `docs/SECURITY_AUDIT.md`.

`connect-src` includes `data:` — fontkit (a `@react-pdf/renderer` dependency, used for PDF export) fetches
its WASM binary as a `data:` URI; without it the fetch is CSP-blocked and PDF export's font subsetting fails.
`font-src`/`img-src` already allow `data:`, but that doesn't cover `connect-src`.

## `cargo check` fails on a derive crate

If `cargo check` with `CARGO_PROFILE_DEV_DEBUG=0` fails on a derive crate (seen: `zerofrom_derive`), stripping is the cause.
Run it with `CARGO_PROFILE_DEV_STRIP=false CARGO_PROFILE_DEV_BUILD_OVERRIDE_STRIP=false`.

## Mac App Store build

`scripts/build-appstore.sh` builds a sandboxed variant: overlay `src-tauri/appstore.conf.json` (id
`com.pranavraut.udaan`), Cargo feature `appstore`, frontend flag `IS_APPSTORE` (`src/lib/distribution.ts`).
Ad-hoc signed by default; the signed `.pkg` path is untested until the Apple certificate and profile exist.

- **Own ports: 3029 (Next), 39227 (MCP), 39228 (tunnel).** `wait_for_local_server` accepts any listener, so on
  shared ports the store build would attach to a running direct-download Udaan and look healthy.
- **Works in the sandbox:** the bundled Next and MCP servers and the `cloudflared` tunnel. **Can't work:** one-click
  Claude Desktop/Codex (`HOME` is the container, so the config is written there and still reports success) and
  stdio MCP (Node signed with `inherit` crashes, exit 133, when anything but the app starts it).
- The script signs `src-tauri/resources/next` in place, so `node-bin/node` there won't run from a shell
  afterwards. Use the system Node to test the bundled server.
- Nothing may write inside the bundle: `images.unoptimized` is on because the image optimizer caches there.
- `mis-aligned LINKEDIT` or `can't find crate` for a proc macro (Rust 1.90 on macOS 27) is symbol stripping: the
  script sets `CARGO_PROFILE_RELEASE_STRIP=false`, also for build-override.
