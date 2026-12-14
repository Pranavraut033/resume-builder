# Distribution & Code Signing Guide

Udaan releases ship installers for all three desktop platforms: macOS (`.dmg`), Windows (`.exe` NSIS installer and `.msi`), and Linux (`.deb`, `.rpm`, `.AppImage`) — see `src-tauri/tauri.conf.json`'s `bundle.targets: "all"` and the release matrix in `.github/workflows/release.yml`.

This guide is scoped to **macOS** because that's the only platform with a manual signing step: releases are signed with an Apple **Developer ID Application** certificate and notarized by Apple, so Gatekeeper opens the app without a warning. Setting this up means exporting the certificate and wiring it plus notarization credentials into GitHub Actions secrets (below). Without those secrets, CI falls back to ad-hoc signing (forks still build, but users get the Gatekeeper prompt). Windows and Linux need no equivalent setup:

- **Windows** — CI generates a fresh, ephemeral self-signed certificate on every release build (see the "Create self-signed certificate (Windows)" step in `release.yml`). There's no cert to create or store as a secret; SmartScreen just shows a one-time "unknown publisher" warning on install.
- **Linux** — the `.deb`, `.rpm`, and `.AppImage` bundles aren't code-signed at all; nothing to configure.

All three platforms use the same Ed25519 updater key (Section 2 below) to sign the auto-update payload, regardless of OS.

---

## Prerequisites

- macOS 11 or later (for building)
- Xcode Command Line Tools: `xcode-select --install`
- Rust + Cargo: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`
- Node.js 22 (pinned in `.nvmrc`): `brew install node` or `nvm install`

---

## 1. Developer ID Certificate and Notarization Credentials

Requires an active Apple Developer Program membership.

### Create and export the certificate

1. In Xcode → **Settings → Accounts → Manage Certificates**, click **+** → **Developer ID Application**
   (or create it at developer.apple.com → Certificates, using a CSR from Keychain Access). It lands in your
   login keychain together with its private key.
2. Check it's there and copy the full identity name:

   ```bash
   security find-identity -v -p codesigning
   # e.g. "Developer ID Application: Your Name (TEAMID1234)"
   ```

3. In **Keychain Access → My Certificates**, right-click the certificate → **Export…** → save as
   `udaan-developer-id.p12` with a password. Keep the file out of the repo.

### Notarization credentials (pick one)

- **Apple ID + app-specific password**: create an app-specific password at account.apple.com →
  Sign-In and Security → App-Specific Passwords. Team ID is on developer.apple.com → Membership details.
- **App Store Connect API key** (no personal Apple ID in CI): App Store Connect → Users and Access →
  Integrations → App Store Connect API → generate a key with the Developer role. Note the Key ID and Issuer
  ID and download the `AuthKey_<KEYID>.p8` (downloadable once).

### Signing identity in Tauri config

`src-tauri/tauri.conf.json` stays at `"signingIdentity": "-"` (ad-hoc). The real identity comes from the
`APPLE_SIGNING_IDENTITY` env var, which overrides the config: CI sets it from the secret, and locally you
can run `APPLE_SIGNING_IDENTITY="Developer ID Application: …" npm run tauri build`. Hardened runtime is on
by default in Tauri v2; the app's own entitlements (`src-tauri/entitlements.plist`, sandbox off) are unchanged.

### Bundled binaries (resources/next)

The app ships its own Node runtime and Next server under `resources/next` (`node-bin/node`, `.node` native
addons, Prisma engines). Tauri doesn't sign those, and notarization rejects unsigned or non-hardened
binaries. The release workflow's **Pre-build and sign bundled server (macOS)** step therefore runs
`npm run build && npm run prepare:tauri-server` itself, signs every Mach-O under `src-tauri/resources/next`
with hardened runtime and `src-tauri/node.entitlements` (`allow-jit` + `allow-unsigned-executable-memory`,
needed by V8), and tells Tauri to skip its `beforeBuildCommand` (the prepare script wipes
`resources/next`, which would discard the signatures). A **Verify bundled node signature** step then checks
the built `.app`. If a native addon ever fails to load with a "different Team IDs" error, add
`com.apple.security.cs.disable-library-validation` to `node.entitlements`.

---

## 2. Generate Tauri Update Signing Keys

The updater requires a separate Ed25519 key pair to verify update packages.

```bash
# Generate keys (save the output — the private key is shown only once)
npx tauri signer generate -w ~/.tauri/udaan-update.key

# This outputs:
#   Private key: (saved to ~/.tauri/udaan-update.key)
#   Public key:  (copy this into tauri.conf.json)
```

Copy the **public key** into `src-tauri/tauri.conf.json`:

```json
"plugins": {
  "updater": {
    "pubkey": "YOUR_PUBLIC_KEY_HERE"
  }
}
```

---

## 3. Build Locally

```bash
# Install dependencies
npm ci

# Generate Prisma client
npx prisma generate

# Build and stage the bundled Next standalone server files
npm run build
npm run prepare:tauri-server

# Build the app (creates .dmg and .app in src-tauri/target/release/bundle/)
npm run tauri build
```

`npm run prepare:tauri-server` copies:

- `.next/standalone` into `src-tauri/resources/next`
- `.next/static` into `src-tauri/resources/next/.next/static`
- `public` into `src-tauri/resources/next/public`

This is required so the packaged app can run Next.js with Server Actions.

Output locations:

- `.dmg`: `src-tauri/target/release/bundle/dmg/Udaan_<version>_<arch>.dmg` (`_aarch64` on Apple Silicon, `_x64` on Intel; the release workflow ([Section 5](#5-github-actions-cicd-setup)) builds each as a separate matrix job and ships both `.dmg`s on the release — not a combined universal binary)
- `.app`: `src-tauri/target/release/bundle/macos/Udaan.app`

### Verify code signing

```bash
codesign -vv --deep --strict "src-tauri/target/release/bundle/macos/Udaan.app"
# Should show: "satisfies its Designated Requirement"
spctl -a -vv -t exec "src-tauri/target/release/bundle/macos/Udaan.app"
# Notarized builds show: "accepted  source=Notarized Developer ID"
```

---

## 4. Test the Installer

1. Double-click the `.dmg` to mount it
2. Drag **Udaan** → **Applications**
3. Launch it: a notarized build opens with at most the standard "downloaded from the internet" prompt

An ad-hoc build (no Developer ID secrets) instead gets _"Udaan cannot be verified"_; open it with
right-click → **Open** → **Open**, or `xattr -d com.apple.quarantine /Applications/Udaan.app`.

---

## 5. GitHub Actions CI/CD Setup

### Required Secrets

Configure these in your GitHub repository under **Settings → Secrets and variables → Actions**:

| Secret                               | Description                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `APPLE_CERTIFICATE`                  | Base64-encoded Developer ID Application `.p12`                                                                           |
| `APPLE_CERTIFICATE_PASSWORD`         | Password set during `.p12` export                                                                                        |
| `APPLE_SIGNING_IDENTITY`             | Full identity, e.g. `Developer ID Application: Your Name (TEAMID1234)` — if unset, CI falls back to ad-hoc signing (`-`) |
| `KEYCHAIN_PASSWORD`                  | Any strong random password for the temporary CI keychain                                                                 |
| `APPLE_ID`                           | Notarization option A: Apple ID email                                                                                    |
| `APPLE_PASSWORD`                     | Notarization option A: app-specific password (not your Apple ID password)                                                |
| `APPLE_TEAM_ID`                      | Notarization option A: 10-character Team ID                                                                              |
| `APPLE_API_KEY`                      | Notarization option B: App Store Connect API Key ID                                                                      |
| `APPLE_API_ISSUER`                   | Notarization option B: Issuer ID                                                                                         |
| `APPLE_API_KEY_P8`                   | Notarization option B: full contents of `AuthKey_<KEYID>.p8` (CI writes it to a temp file as `APPLE_API_KEY_PATH`)       |
| `TAURI_SIGNING_PRIVATE_KEY`          | Contents of `~/.tauri/udaan-update.key`                                                                                  |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | Password for the update signing key (if set)                                                                             |

Set either option A or option B for notarization, not both. With a signing identity but no notarization
secrets, the build is Developer ID signed but not notarized (Gatekeeper still warns). Only `release.yml`
notarizes; `build.yml` and `canary.yml` still sign ad-hoc.

### Encode the certificate for GitHub Secrets

```bash
base64 -i udaan-developer-id.p12 | pbcopy
# Paste the clipboard value into the APPLE_CERTIFICATE secret
```

### Workflows

| Workflow                   | File                            | Trigger                                                                                                                                                          |
| -------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build (manual smoke build) | `.github/workflows/build.yml`   | Manual (`workflow_dispatch`) — matrix builds macOS, Windows, and Linux                                                                                           |
| CI (type-check + lint)     | `.github/workflows/ci.yml`      | Push, pull requests — no build or signing, just `type-check`/`lint`                                                                                              |
| Release                    | `.github/workflows/release.yml` | Push of a version tag (e.g. `v1.0.0`), or manual dispatch with a `tag` input                                                                                     |
| Canary                     | `.github/workflows/canary.yml`  | Push to the `canary` branch — builds "Udaan Canary", a side-by-side app with its own bundle id/endpoint for testing self-updates end-to-end (macOS aarch64 only) |

### Publishing a Release

```bash
# Bump version in package.json and src-tauri/tauri.conf.json
# Then tag and push:
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions will automatically:

1. Create a draft GitHub release
2. Build macOS (arm64 + x64 `.dmg`), Windows (`.exe` NSIS installer + `.msi`), and Linux (`.deb`, `.rpm`, `.AppImage`) installers
3. Sign macOS with your Developer ID (bundled Node/addons first, then the app), notarize and staple it (or ad-hoc sign only, if `APPLE_SIGNING_IDENTITY` isn't set) and Windows with the CI-generated ephemeral certificate; Linux packages ship unsigned
4. Sign the update package (all platforms) with your Ed25519 key
5. Upload each platform's installer/`.app.tar.gz` and generated `update.json` to the release
6. Publish the release (undraft it)

---

## 6. Update Mechanism

The app checks for updates 5 seconds after launch by querying:

```
https://github.com/Pranavraut033/resume-builder/releases/latest/download/update.json
```

If a newer version is found, a modal (mounted at the app root, so it renders on every route) walks through
Available → Downloading → Installing → Ready to restart. The Installing step exists because the download
finishing is not the same as the install finishing — installing the app bundle (gunzip + untar + swap in
place) still takes tens of seconds after the download completes, so the Restart button is deliberately held
back until that's actually done. Every step is logged, both client-side (`$APPDATA/logs/client.log`) and
Rust-side (the OS log dir — `~/Library/Logs/<bundle id>/rust.log` on macOS). The modal also offers a manual
"download installer" fallback that fetches the matching platform installer to a temp dir and opens it,
for when in-place update isn't wanted or fails. See
[`.claude/knowledge/desktop-tauri.md`](../.claude/knowledge/desktop-tauri.md) for the full mechanics.

To verify a self-update end-to-end without cutting a release, run `npm run test:local-update` — it builds
the app twice locally (current version pointed at a throwaway local server, and one version up as the
signed payload) and serves the update from `localhost`. There's also a `canary` branch
(`.github/workflows/canary.yml`) that builds a side-by-side "Udaan Canary" app against a real, moving
prerelease on GitHub, for testing platforms other than macOS aarch64.

---

## Troubleshooting

### Build fails with "code signing failed"

Check that `APPLE_SIGNING_IDENTITY` exactly matches the identity `security find-identity -v -p codesigning` prints, and that `APPLE_CERTIFICATE` holds the matching `.p12` (with private key).

### Notarization rejected

Run `xcrun notarytool log <submission-id> --apple-id … --team-id …` (or `--key/--key-id/--issuer`) to see which file failed. A binary under `resources/next` listed as unsigned or missing hardened runtime means the pre-sign step missed it.

### "The application is damaged and can't be opened"

This happens to ad-hoc-signed builds when quarantine attributes are set. Run:

```bash
xattr -d com.apple.quarantine /Applications/Udaan.app
```

As of v1.11.0, the app clears `com.apple.quarantine` off its own bundle at launch and again right after `downloadAndInstall()` finishes (`clear_quarantine` in `src-tauri/src/lib.rs`), since the ad-hoc-signed build otherwise inherits and repropagates quarantine to the freshly-extracted update bundle every time. Users on v1.10 or earlier still need one manual reinstall to pick this up; after that, autoupdate is self-healing.

### App launches but shows a blank page / cannot connect

The packaged app starts a local Next server at `127.0.0.1:3009` (distinct from the `3008` used by `npm run dev`), using a Node runtime bundled into the app by `scripts/prepareTauriServer.mjs` — the end user does not need Node.js installed. Check `$APPDATA/logs/server.log` for the actual startup error (see the project's `CLAUDE.md` for the exact path per OS).

### Updater doesn't detect new versions, or update install doesn't seem to apply

- Confirm `update.json` was uploaded to the GitHub release
- Confirm the `pubkey` in `tauri.conf.json` matches your Ed25519 public key
- Check the version in `update.json` is greater than the installed version
- Check both logs for the actual failure — `$APPDATA/logs/client.log` (JS side) and
  `~/Library/Logs/<bundle id>/rust.log` (macOS Rust side; OS-specific path elsewhere) — the updater used to
  log nothing at all on either side, so a silent failure was previously undiagnosable
- Reproduce locally with `npm run test:local-update` rather than guessing against a real release

### CI build succeeds but `.dmg` is not signed

Verify `APPLE_SIGNING_IDENTITY` secret is set and matches the imported certificate's CN exactly.
