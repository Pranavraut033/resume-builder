# Udaan

![CI](https://github.com/Pranavraut033/resume-builder/actions/workflows/ci.yml/badge.svg)
![License](https://img.shields.io/badge/license-GPL--3.0-blue.svg)
![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue.svg)
![Tauri](https://img.shields.io/badge/Tauri-2-orange.svg)

**Udaan** (उड़ान — "flight, takeoff") is a free, local-first desktop app that turns a job description and your base profile into a tailored resume and cover letter. You connect the chat assistant you already use (Claude Desktop, Claude Code, Codex) and it writes; Udaan keeps your profile, jobs, versions and status, renders the PDF, and enforces your rules and facts on whatever the assistant writes. No account. Your assistant's plan may cost money; Udaan itself doesn't.

## Demo

![Inline WYSIWYG editor](./landing/public/screenshots/editor.png)

More screenshots and demo clips (Fit Check, cover letters, customization) are on the [landing page](https://udaan.pranavraut.dev).

## Features

- **Base profile**: one reusable profile (experience, skills, projects, education) stored locally in SQLite
- **Bookmarks**: save a job URL without generating a resume yet — JD parsing runs in a background queue (up to 5 concurrent), so you can keep pasting URLs; run a quick Fit Check against your base profile right from the list, promote a bookmark to a tracked job later, and bulk-clear stale bookmarks (30/60/90 days) from `/bookmarks`
- **Job tracking**: manage applications with status (Bookmarked, Draft, Applied, Interview, Offer, Rejected); hide finished/irrelevant jobs from the dashboard grid without deleting them, with quick fit-level and status filters
- **Job parsing**: paste a job description or a link and get structured requirements; URLs on Ashby, Greenhouse, Lever, Personio and similar systems are read from the system itself
- **Resume & cover letter tailoring**: your connected assistant writes content tailored to each job from your base profile
- **Resume preferences per profile**: pages (2 by default), projects (3), skills (20), keep my summary as written, leave off phone/address/date of birth. Code enforces them on whatever the assistant writes
- **Contact details stay home**: your assistant sees placeholders by default (the PDF has the real values), and Settings logs what it read
- **Reader persona and Review**: pick a reader persona per job, then run one Review (the reader's first impression, and a list of mistakes to fix by hand) that reads the real rendered PDF
- **Job search through your assistant**: needs the separate free [jobsearch](https://github.com/Pranavraut033/jobsearch) plugin
- **Sample run**: try the app on a fictional sample with no AI and no setup
- **Works without AI**: add jobs, edit the resume, write the cover letter and export the PDF by hand; Review still runs its offline checks. See [docs/FREE_SETUP.md](./docs/FREE_SETUP.md)
- **Inline WYSIWYG editor**: edit the generated resume directly on the rendered document, with zoom controls and version history (`/job/[jobId]`)
- **19 templates in 5 categories**: per-job color/font/layout customization, A4 or US Letter pages (A4 by default), plus a unified Document Size preset (compact→spacious) that scales font size, margins, line height, and spacing together; the on-screen preview and the exported PDF follow one shared size and spacing spec, so what you edit is what you download
- **EU/German CVs**: optional profile photo, nationality, date of birth, and hobbies section; DE/EU region prompt guidance; an Anschreiben cover letter style
- **Documents view**: browse all generated resumes and cover letters across jobs (`/documents`)
- **Notifications**: a bell in the sidebar shows background task progress and results (e.g. bookmark parsing, job creation — which now runs off the page and links back to the finished job), with history and a clear-all action
- **PDF & TXT export**: generate application-ready documents, named `First_Last_Company_Resume.pdf`; **Preview PDF** shows the exact exported file before you download, and a hint suggests a smaller size or fit-to-one-page when the last page is nearly empty
- **Optional built-in AI**: two providers, local Ollama or one custom OpenAI-compatible endpoint (base URL + key, e.g. OpenRouter, NVIDIA NIM, a local proxy). Only needed if you don't connect an assistant. See [docs/FREE_SETUP.md](./docs/FREE_SETUP.md) for running entirely without paid API access.
- **No API key needed**: use the assistant plan you already have. Tested and supported: Claude Desktop, Claude Code and Codex (one-click connect or plugin); claude.ai in a browser works through a private tunnel link. Other MCP assistants may work but are untested (Settings → Connect your assistant)
- **MCP server**: drive the same job-parsing, tailoring and review flows, plus reading and editing your base profile with a diff preview before anything saves, from Claude Desktop or another MCP host on your own chat subscription — no API key configured in this app required. Install the Claude Code plugin with `/plugin marketplace add Pranavraut033/udaan-plugin` then `/plugin install udaan@udaan` — nothing to download; see [docs/MCP.md](./docs/MCP.md)
- **Secure key storage**: API keys are AES-256-GCM encrypted on disk (desktop), keyed off a per-install master key held in the OS keychain, or `localStorage` (web) — never on the server
- **Backup & restore**: export the entire local database to a JSON file and restore it later, from **Settings**
- **Local-first**: all data in a local SQLite database; no mandatory cloud dependency

## Download & Install

Prebuilt desktop apps for macOS, Windows, and Linux are published on the [Releases](https://github.com/Pranavraut033/resume-builder/releases) page for every `v*.*.*` tag from v1.13.1 onward — earlier tags are macOS-only.

| Platform              | File                                       | Notes                                          |
| --------------------- | ------------------------------------------ | ---------------------------------------------- |
| macOS (Apple Silicon) | `Udaan_<version>_aarch64.dmg`              | M1/M2/M3/M4                                    |
| macOS (Intel)         | `Udaan_<version>_x64.dmg`                  | Intel Macs                                     |
| Windows               | `Udaan_<version>_x64-setup.exe`            | NSIS installer                                 |
| Linux                 | `Udaan_<version>_amd64.AppImage` or `.deb` | AppImage is portable; `.deb` for Debian/Ubuntu |

macOS builds are signed with an Apple Developer ID and notarized, so they need no Gatekeeper workaround (from v1.24.0 onward). The Windows installer is **self-signed**, so SmartScreen shows a one-time warning — follow the steps below to get past it.

### macOS

1. Open the downloaded `.dmg` and drag **Udaan** into **Applications**
2. Open it like any other app; macOS may ask once to confirm, because it was downloaded from the internet

### Windows

1. Run the `*-setup.exe` installer
2. Windows SmartScreen will show _"Windows protected your PC"_ — click **More info**, then **Run anyway**
3. Follow the installer prompts

### Linux

- **AppImage** (portable, no install):
  ```bash
  chmod +x Udaan_*_amd64.AppImage
  ./Udaan_*_amd64.AppImage
  ```
- **.deb** (Debian/Ubuntu):
  ```bash
  sudo dpkg -i Udaan_*_amd64.deb
  ```

## Tech Stack

- **Framework**: Next.js 16 (App Router, Server Actions)
- **Desktop**: Tauri 2
- **Database**: SQLite via Prisma ORM 7
- **Styling**: Tailwind CSS v4
- **State**: Zustand (LLM provider/model selection, notifications, background bookmark-parsing queue)
- **LLM providers**: Ollama or one custom OpenAI-compatible endpoint (client-side); provider base classes/prompt infra live in the `@pranavraut033/llm-core` package (`packages/llm-core/`), ATS scoring logic in `@pranavraut033/ats-checker` (`packages/ats-checker/`)
- **PDF export**: `@react-pdf/renderer` (preview rendered with `pdfjs-dist`)
- **Drag & drop**: `@dnd-kit`
- **Testing**: Vitest + Testing Library, Playwright for e2e

## Architecture

**Hard rule: Server = database only, LLM calls = client only.**

```
┌──────────────────────────────┐      ┌────────────────────────────────┐
│ Your assistant (main path)   │      │ Client (Browser / Tauri)       │
│ Claude Desktop / Code, Codex │      │ ├─ UI + inline editor          │
│ writes on its own plan       │      │ └─ Built-in AI (optional):     │
└──────────────┬───────────────┘      │    Ollama or one OpenAI-       │
               │ MCP (stdio / HTTP)   │    compatible endpoint, keys   │
               ▼                      │    in encrypted store          │
┌──────────────────────────────┐      │    (src/lib/llm/domainOps.ts)  │
│ MCP server (src/mcp/)        │      └───────────────┬────────────────┘
│ prompts, guards, resume      │                      │ Server Actions
│ rules, redaction, PDF render │                      │ (DB only)
│ no LLM calls, no keys        │                      ▼
└──────────────┬───────────────┘      ┌────────────────────────────────┐
               │ own Prisma client    │ Next.js server (src/actions/)  │
               │                      │ Prisma CRUD only               │
               │                      └───────────────┬────────────────┘
               │                                      │
               ▼                                      ▼
┌─────────────────────────────────────────────────────────────────────┐
│ Local SQLite file (WAL mode, both processes share it)               │
└─────────────────────────────────────────────────────────────────────┘
```

**Why client-side LLM?**

- API keys never leave the client (Tauri encrypted storage / `localStorage`), so they're never exposed to a server you don't control
- No backend to host, rate-limit, or pay for — the optional built-in AI uses your own endpoint key (or Ollama locally for free), and the main route needs no key in Udaan at all
- Clean separation: the Next.js server only ever talks to SQLite

The **MCP server** (`src/mcp/`) is the main way to drive the same flows: an external chat host (Claude Desktop, etc.) reasons on its own subscription while the server hands out this app's prompts and validates/persists results into the same local SQLite database — no LLM calls and no API keys touched inside the server itself. Off by default; see [docs/MCP.md](./docs/MCP.md).

## Getting Started

### Prerequisites

- Node.js 24 (pinned in `.nvmrc`; run `nvm use`)
- Rust + the Tauri CLI prerequisites ([tauri.app/start/prerequisites](https://tauri.app/start/prerequisites/)) — only needed for the desktop build

### Installation

```bash
# Install dependencies
npm install

# Generate the Prisma client and create the SQLite database
npm run db:generate
npm run db:push

# Start the web app (http://localhost:3008)
npm run dev
```

### Configuration

The app reads a `.env` file for local database/server settings:

| Variable       | Default       | Description                             |
| -------------- | ------------- | --------------------------------------- |
| `DATABASE_URL` | `file:dev.db` | SQLite connection string used by Prisma |
| `PORT`         | `3008`        | Port for the Next.js dev/start server   |

AI provider API keys are **not** set via environment variables — add them in-app under `/settings`, where they're stored in Tauri's encrypted store (desktop) or `localStorage` (web). Ollama requires no key, just a local Ollama install.

### Desktop build (Tauri)

```bash
npm run tauri dev    # desktop app in development
npm run tauri build  # produces .dmg / .exe / .AppImage
```

## Usage Walkthrough

1. Run `npm run dev` and open [http://localhost:3008](http://localhost:3008). On a fresh database the first-run setup opens by itself: add your resume, connect your assistant and send it one message. Steps 2 to 4 are the same thing by hand
2. Go to **Settings → Connect your assistant** (`/settings#assistant`) and pick how you use AI — no API key needed for the first two:
   - **Claude Desktop or Codex** (ChatGPT plan): one click registers Udaan with the app; you then just chat with it.
   - **A chat in your browser** (ChatGPT, Gemini, Claude): Udaan makes a private link and shows the steps for your chat; it works while Udaan is open.
   - **Built-in AI (optional)**: an OpenAI-compatible endpoint (base URL + key) or local Ollama, on the **Built-in AI** tab.
3. Go to **Profile** (`/profile`) and fill in your base profile: everything you have done. It is your pool; each job's resume takes what fits from it
4. Create a job (`/job/new`): paste a job description or a link, then ask your connected assistant to tailor the resume and cover letter (or use the optional built-in AI). (Or save it as a bookmark first from `/bookmarks` — parsing happens in the background — then click **Start tracking** later to jump straight to tailoring.)
5. Open the job (`/job/[jobId]`) and edit the result in the inline WYSIWYG editor — pick a template and tweak colors/fonts
6. Export as PDF or TXT from the job page; browse past versions across jobs on the **Documents** page (`/documents`)

## Project Structure

```
udaan/
├── src/
│   ├── app/                      # Next.js App Router pages
│   │   ├── bookmarks/             # Save job URLs, background JD parsing queue
│   │   ├── job/new/              # Create job + AI generation (or promote a bookmark)
│   │   ├── job/[jobId]/          # Job detail (Inline WYSIWYG editor)
│   │   ├── documents/             # All generated resumes/cover letters + version history
│   │   ├── profile/              # Base profile editor
│   │   └── settings/             # Connect your assistant, built-in AI, preferences, backup
│   ├── actions/                  # Server Actions (Prisma CRUD only)
│   ├── components/
│   │   ├── job/templates/        # TemplateRenderer (dispatches to engine, falls back to modern-minimal)
│   │   └── job-v2/
│   │       └── engine/            # Shared template engine (DOM rendering, section registry, template configs)
│   ├── lib/
│   │   ├── llm/                  # Client-side LLM providers + services (base classes from @pranavraut033/llm-core)
│   │   ├── pdf/                   # PDF generation engine (mirrors the DOM engine)
│   │   ├── prisma.ts             # Prisma client singleton
│   │   └── keyStorage.ts         # Tauri/localStorage API key storage
│   ├── mcp/                      # Optional MCP server exposing resume flows as tools (see docs/MCP.md)
│   └── types/                    # Shared TypeScript types
├── skills/resume-mcp/             # SKILL.md runbook for driving the MCP server's tool chain
├── packages/llm-core/             # LLM provider base classes, prompt resolver, registry (local package)
├── packages/ats-checker/          # ATS scoring/parsing logic (local package)
├── landing/                       # Astro marketing landing page (separate app)
├── prisma/schema.prisma          # Database schema
├── src-tauri/                    # Tauri desktop app
├── e2e/                           # Playwright e2e specs
└── docs/
    ├── plans/                     # PRDs, requirements, implementation plans
    ├── UI_COMPONENTS_GUIDE.md
    ├── DISTRIBUTION.md
    ├── SECURITY_AUDIT.md
    ├── FREE_SETUP.md               # Running the whole app for free (your assistant via MCP, Ollama, OpenAI-compatible endpoint)
    ├── MCP.md                     # MCP server setup, security, troubleshooting
    └── MCP_ARCHITECTURE.md        # MCP server internals: tool surface, request lifecycle, add_job draft state machine
```

## Available Scripts

| Command                             | Description                              |
| ----------------------------------- | ---------------------------------------- |
| `npm run dev`                       | Start the Next.js dev server (port 3008) |
| `npm run build`                     | Production build                         |
| `npm run start`                     | Start the production server              |
| `npm run lint` / `lint:fix`         | ESLint (with autofix)                    |
| `npm run format` / `format:check`   | Prettier write/check                     |
| `npm run type-check`                | `tsc --noEmit`                           |
| `npm run test`                      | Vitest (watch mode)                      |
| `npm run test:run`                  | Vitest single run                        |
| `npm run test:coverage`             | Vitest with coverage                     |
| `npm run test:e2e` / `test:e2e:ui`  | Playwright e2e suite (with UI mode)      |
| `npm run db:generate`               | `prisma generate`                        |
| `npm run db:push`                   | `prisma db push`                         |
| `npm run db:studio`                 | Prisma Studio GUI                        |
| `npm run tauri dev` / `tauri build` | Tauri desktop app dev/build              |
| `npm run mcp`                       | Run the MCP server over stdio            |
| `npm run build:mcp`                 | Bundle the MCP server into `dist-mcp/`   |

Before committing: `npm run lint:fix && npm run format && npm run type-check`.

## Contributing

1. Read [CLAUDE.md](./CLAUDE.md) for the architecture rules this codebase enforces (server = DB only, LLM = client only)
2. Check [docs/plans/requirements.md](./docs/plans/requirements.md) for feature scope
3. Run `npm run lint:fix && npm run format && npm run type-check` and `npm run test:run` before opening a PR (add `npm run test:e2e` for changes touching the job flow or navigation)

## License

Copyright (c) 2026 Pranav Raut. Licensed under GPL-3.0-or-later — see [LICENSE](./LICENSE).
