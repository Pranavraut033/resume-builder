use std::{
    fs,
    io::{BufRead, BufReader, Write},
    path::{Path, PathBuf},
    process::{Child, Stdio},
    sync::{mpsc, Mutex},
    thread,
    time::Duration,
};

use tauri::Manager;

use crate::{bundled_resource_dir, hidden_command, wait_for_local_server, NODE_EXE};

/// Local port the bundled MCP HTTP transport (`src/mcp/http.ts`) listens on
/// — matches that file's own `PORT` env fallback
/// (`Number(process.env.PORT) || 39217`), so this isn't a second source of
/// truth for the port, just the same default made explicit for the spawned
/// child. Distinct from 3008 (Next dev server) and 3009 (bundled Next
/// server).
const MCP_SERVER_PORT: u16 = if cfg!(feature = "appstore") { 39227 } else { 39217 };

/// How long to wait for a freshly-spawned MCP server to accept connections.
/// Generous because the first launch after an app update spawns a
/// freshly-extracted, previously-unscanned bundled Node binary — macOS
/// Gatekeeper can scan it before it's allowed to run, on top of the normal
/// ~1s Node startup, same class of slowness `spawn_bundled_next_server`
/// budgets tens of seconds for.
const MCP_SERVER_START_TIMEOUT: Duration = Duration::from_secs(20);

/// How long to probe the port before spawning, to detect something else
/// already listening there (e.g. an MCP child from a previous instance that
/// didn't get cleaned up by `RunEvent::Exit` — see `mcp_server_start`).
const MCP_SERVER_PORT_PROBE: Duration = Duration::from_millis(300);

/// Separate from `NextServerState` — this process is independently
/// started/stopped by the user via the Settings toggle, never auto-started.
pub struct McpServerState(pub Mutex<Option<Child>>);

/// Port of the second, token-guarded MCP HTTP process that only the tunnel
/// talks to. Kept apart from `MCP_SERVER_PORT` so the local server stays
/// token-free and the tunnel can be torn down without touching it.
const MCP_TUNNEL_PORT: u16 = if cfg!(feature = "appstore") { 39228 } else { 39218 };

/// How long to wait for cloudflared to print its trycloudflare.com URL.
const TUNNEL_URL_TIMEOUT: Duration = Duration::from_secs(30);

/// "Connect claude.ai": a Cloudflare quick tunnel to a token-guarded MCP
/// server. Never auto-started; killed on `RunEvent::Exit` (lib.rs).
pub struct McpTunnel {
    server: Child,
    cloudflared: Child,
    url: String,
}

impl McpTunnel {
    fn alive(&mut self) -> bool {
        matches!(self.server.try_wait(), Ok(None))
            && matches!(self.cloudflared.try_wait(), Ok(None))
    }

    pub fn kill(mut self) {
        for child in [&mut self.cloudflared, &mut self.server] {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

pub struct McpTunnelState(pub Mutex<Option<McpTunnel>>);

/// Repo root when running under `tauri dev`. `CARGO_MANIFEST_DIR` is
/// `<repo>/src-tauri`, baked in at compile time — this only ever makes sense
/// when developing this repo itself; an end user's installed app always
/// takes the release branch in `spawn_mcp_server` instead.
fn dev_repo_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .expect("CARGO_MANIFEST_DIR should have a parent directory")
        .to_path_buf()
}

/// Locates `resources/next/mcp/` — produced by `scripts/prepareTauriServer.mjs`
/// alongside the Next server's own bundled resources — under either of the
/// two resource-dir shapes Tauri produces per-platform (see the identical
/// pattern in `spawn_bundled_next_server`, `lib.rs`). Shared by
/// `spawn_mcp_server` (which needs it to start the server) and
/// `mcp_server_stdio_command` (which needs it to tell an external MCP host
/// — Claude Code, Claude Desktop — where the bundled entrypoint lives,
/// without that host needing this repo cloned at all).
fn find_bundled_mcp_dir(resource_dir: &Path) -> Result<PathBuf, String> {
    let candidate_dirs = [
        resource_dir.join("next").join("mcp"),
        resource_dir.join("resources").join("next").join("mcp"),
    ];

    candidate_dirs
        .iter()
        .find(|dir| dir.join("stdio.js").exists())
        .cloned()
        .ok_or_else(|| {
            let checked_paths = candidate_dirs
                .iter()
                .map(|dir| dir.join("stdio.js").display().to_string())
                .collect::<Vec<_>>()
                .join(", ");
            format!(
                "Bundled MCP server entrypoint not found. Checked: {checked_paths}. Run `npm run build:mcp && npm run prepare:tauri-server` (or `npm run tauri build`) first."
            )
        })
}

/// The bundled Node runtime `mcp_dir`'s sibling `node-bin/node` — see
/// `spawn_bundled_next_server`'s own comment on why a bundled binary (ABI-
/// matched to the native `better-sqlite3` module built alongside it) is used
/// instead of trusting the end user's own system `node`, if any.
fn find_bundled_node_bin(mcp_dir: &Path) -> Result<PathBuf, String> {
    let node_bin = mcp_dir
        .parent()
        .ok_or_else(|| "Could not resolve the MCP server's parent directory".to_string())?
        .join("node-bin")
        .join(NODE_EXE);
    if !node_bin.exists() {
        return Err(format!(
            "Bundled Node runtime not found at {}. Run `npm run tauri build` (which runs scripts/prepareTauriServer.mjs) rather than invoking cargo/tauri directly.",
            node_bin.display()
        ));
    }
    Ok(node_bin)
}

/// Spawns the bundled MCP HTTP server using the same bundled Node runtime
/// the Next server uses — see `spawn_bundled_next_server` in `lib.rs`. Never
/// called from `.setup()`; only from `mcp_server_start`, on demand.
fn spawn_mcp_server(
    resource_dir: PathBuf,
    app_data_dir: &Path,
    log_file: &Path,
    port: u16,
    tunnel_token: Option<&str>,
) -> Result<Child, String> {
    let mcp_dir = find_bundled_mcp_dir(&resource_dir)?;
    let node_bin = find_bundled_node_bin(&mcp_dir)?;

    // MCP server logs go here instead of Stdio::null(), separate from the
    // Next server's own server.log — see fs::File::create + try_clone below,
    // matching spawn_bundled_next_server's pattern.
    let stdout_file = fs::File::create(log_file).map_err(|e| e.to_string())?;
    let stderr_file = stdout_file.try_clone().map_err(|e| e.to_string())?;

    let mut command = hidden_command(&node_bin);
    command
        .arg(mcp_dir.join("http.js"))
        .env("PORT", port.to_string())
        .stdout(Stdio::from(stdout_file))
        .stderr(Stdio::from(stderr_file));
    if let Some(token) = tunnel_token {
        command.env("MCP_TUNNEL_TOKEN", token);
    }

    if cfg!(debug_assertions) {
        // Dev: mirrors `npm run mcp` — there is no app_data_dir/app.db yet in
        // dev (the Next dev server, started separately via `npm run dev`,
        // reads dev.db from the repo-root `.env`). Running with the repo
        // root as the working directory lets `src/mcp/db.ts`'s own dotenv
        // fallback find that same `.env`/DATABASE_URL, instead of pointing at
        // an unrelated app.db.
        command.current_dir(dev_repo_root());
    } else {
        // Release: the exact same file spawn_bundled_next_server points the
        // Next server at, so MCP-made changes show up in the app immediately.
        let database_url = format!("file:{}", app_data_dir.join("app.db").display());
        command
            .current_dir(&mcp_dir)
            .env("DATABASE_URL", &database_url);
    }

    command.spawn().map_err(|e| {
        format!(
            "Failed to spawn bundled MCP server node ({}): {e}",
            node_bin.display()
        )
    })
}

/// Starts the MCP server if it isn't already running and waits for its port
/// to accept connections, returning the port on success. Returns the same
/// port without respawning if it's already running.
#[tauri::command]
pub fn mcp_server_start(app: tauri::AppHandle) -> Result<u16, String> {
    let state = app.state::<McpServerState>();
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;

    if let Some(child) = guard.as_mut() {
        if matches!(child.try_wait(), Ok(None)) {
            return Ok(MCP_SERVER_PORT);
        }
        // Exited on its own (e.g. crashed) since the last check — clear the
        // stale handle and fall through to respawn.
        *guard = None;
    }

    // We hold no child for this port (checked above), so anything already
    // listening on it is a stranger — most plausibly an MCP child from a
    // previous instance that `RunEvent::Exit` failed to clean up (e.g. a
    // hard process replace during self-update). Fail loudly instead of
    // spawning a second process that will lose the port race and silently
    // die, which is what let this go unnoticed before: the readiness probe
    // below would pass against the stranger while our own child had already
    // exited, and the caller would report success for a server that wasn't
    // actually running.
    if wait_for_local_server("127.0.0.1", MCP_SERVER_PORT, MCP_SERVER_PORT_PROBE) {
        return Err(format!(
            "Port {MCP_SERVER_PORT} is already in use by another process. Quit any other Udaan window and try again."
        ));
    }

    let resource_dir = bundled_resource_dir(&app).map_err(|e| e.to_string())?;
    let app_data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&app_data_dir).map_err(|e| e.to_string())?;
    let logs_dir = app_data_dir.join("logs");
    fs::create_dir_all(&logs_dir).map_err(|e| e.to_string())?;
    let log_path = logs_dir.join("mcp.log");

    let mut child = spawn_mcp_server(
        resource_dir,
        &app_data_dir,
        &log_path,
        MCP_SERVER_PORT,
        None,
    )?;

    if !wait_for_local_server("127.0.0.1", MCP_SERVER_PORT, MCP_SERVER_START_TIMEOUT) {
        let _ = child.kill();
        return Err(format!(
            "Timed out waiting for the MCP server on 127.0.0.1:{MCP_SERVER_PORT}. Check {} for details.",
            log_path.display()
        ));
    }

    // The readiness probe only proves *something* answers on the port — verify
    // it's still our own child before trusting it, in case it bound the port
    // and then immediately crashed.
    if !matches!(child.try_wait(), Ok(None)) {
        return Err(format!(
            "The MCP server process exited immediately after starting. Check {} for details.",
            log_path.display()
        ));
    }

    *guard = Some(child);
    Ok(MCP_SERVER_PORT)
}

/// Kills the MCP server child if running. No-op if it isn't.
#[tauri::command]
pub fn mcp_server_stop(app: tauri::AppHandle) -> Result<(), String> {
    let state = app.state::<McpServerState>();
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(mut child) = guard.take() {
        child.kill().map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Whether the MCP server is currently running, reaping the child handle if
/// it exited on its own (e.g. crashed) since the last check.
#[tauri::command]
pub fn mcp_server_status(app: tauri::AppHandle) -> Result<bool, String> {
    let state = app.state::<McpServerState>();
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(child) = guard.as_mut() {
        if matches!(child.try_wait(), Ok(None)) {
            return Ok(true);
        }
        *guard = None;
    }
    Ok(false)
}

/// The tunnel URL's secret: 32 random bytes as hex, kept in
/// `<app_data>/mcp-tunnel-token` (0600) so the link survives restarts of the
/// tunnel apart from its random hostname. `mcp_tunnel_new_link` deletes it.
fn tunnel_token(app_data_dir: &Path) -> Result<String, String> {
    let path = app_data_dir.join("mcp-tunnel-token");
    if let Ok(existing) = fs::read_to_string(&path) {
        let existing = existing.trim();
        if existing.len() == 64 {
            return Ok(existing.to_string());
        }
    }
    let bytes: [u8; 32] = rand::random();
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    fs::write(&path, &token).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&path, fs::Permissions::from_mode(0o600)).map_err(|e| e.to_string())?;
    }
    Ok(token)
}

/// Bundled `resources/cloudflared/` first, then PATH, then Homebrew's dirs
/// (a GUI app launched from Finder gets a minimal PATH without them).
fn find_cloudflared(resource_dir: &Path) -> Option<PathBuf> {
    let exe = if cfg!(windows) {
        "cloudflared.exe"
    } else {
        "cloudflared"
    };
    let mut candidates = vec![
        resource_dir.join("cloudflared").join(exe),
        resource_dir.join("resources").join("cloudflared").join(exe),
    ];
    if let Some(path) = std::env::var_os("PATH") {
        candidates.extend(std::env::split_paths(&path).map(|dir| dir.join(exe)));
    }
    candidates.extend(
        ["/opt/homebrew/bin", "/usr/local/bin"]
            .iter()
            .map(|dir| Path::new(dir).join(exe)),
    );
    candidates.into_iter().find(|path| path.is_file())
}

/// Picks the public URL out of one cloudflared log line, e.g.
/// `|  https://abc-def.trycloudflare.com   |`. Ignores the API host that
/// shows up in its error lines.
fn parse_tunnel_url(line: &str) -> Option<String> {
    let start = line.find("https://")?;
    let url: String = line[start..]
        .chars()
        .take_while(|c| !c.is_whitespace() && *c != '|')
        .collect();
    (url.ends_with(".trycloudflare.com") && !url.starts_with("https://api.")).then_some(url)
}

/// Starts `cloudflared tunnel --url` and waits for its URL. A thread keeps
/// draining stderr into `log_path` for the tunnel's whole life, or the pipe
/// would fill and block cloudflared.
fn spawn_cloudflared(bin: &Path, log_path: &Path) -> Result<(Child, String), String> {
    let mut log = fs::File::create(log_path).map_err(|e| e.to_string())?;
    let mut child = hidden_command(bin)
        .args(["tunnel", "--no-autoupdate", "--url"])
        .arg(format!("http://127.0.0.1:{MCP_TUNNEL_PORT}"))
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to start cloudflared ({}): {e}", bin.display()))?;
    let stderr = child.stderr.take().ok_or("cloudflared has no stderr")?;
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        let mut tx = Some(tx);
        for line in BufReader::new(stderr).lines().map_while(Result::ok) {
            let _ = writeln!(log, "{line}");
            if let Some(url) = parse_tunnel_url(&line) {
                if let Some(tx) = tx.take() {
                    let _ = tx.send(url);
                }
            }
        }
    });
    match rx.recv_timeout(TUNNEL_URL_TIMEOUT) {
        Ok(url) => Ok((child, url)),
        Err(_) => {
            let _ = child.kill();
            let _ = child.wait();
            Err(format!(
                "Cloudflare didn't hand out a tunnel address. Check your internet connection, and {} for details. A ~/.cloudflared/config.yaml file also blocks quick tunnels.",
                log_path.display()
            ))
        }
    }
}

/// Starts the claude.ai tunnel (or returns the running one's URL): a
/// token-guarded MCP server on `MCP_TUNNEL_PORT` plus a Cloudflare quick
/// tunnel to it. Returns `https://<random>.trycloudflare.com/mcp/<token>`.
#[tauri::command]
pub fn mcp_tunnel_start(app: tauri::AppHandle) -> Result<String, String> {
    let state = app.state::<McpTunnelState>();
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(tunnel) = guard.as_mut() {
        if tunnel.alive() {
            return Ok(tunnel.url.clone());
        }
    }
    if let Some(dead) = guard.take() {
        dead.kill();
    }

    let resource_dir = bundled_resource_dir(&app).map_err(|e| e.to_string())?;
    let app_data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let logs_dir = app_data_dir.join("logs");
    fs::create_dir_all(&logs_dir).map_err(|e| e.to_string())?;

    let cloudflared = find_cloudflared(&resource_dir).ok_or(
        "The tunnel helper (cloudflared) is missing from this install. Reinstall Udaan, or install cloudflared yourself (on a Mac with Homebrew: brew install cloudflared).",
    )?;
    if wait_for_local_server("127.0.0.1", MCP_TUNNEL_PORT, MCP_SERVER_PORT_PROBE) {
        return Err(format!(
            "Port {MCP_TUNNEL_PORT} is already in use by another process. Quit any other Udaan window and try again."
        ));
    }

    let token = tunnel_token(&app_data_dir)?;
    let server_log = logs_dir.join("mcp-tunnel.log");
    let mut server = spawn_mcp_server(
        resource_dir,
        &app_data_dir,
        &server_log,
        MCP_TUNNEL_PORT,
        Some(&token),
    )?;
    if !wait_for_local_server("127.0.0.1", MCP_TUNNEL_PORT, MCP_SERVER_START_TIMEOUT)
        || !matches!(server.try_wait(), Ok(None))
    {
        let _ = server.kill();
        return Err(format!(
            "The tunnel's MCP server didn't start. Check {} for details.",
            server_log.display()
        ));
    }

    let (cloudflared, base) =
        match spawn_cloudflared(&cloudflared, &logs_dir.join("cloudflared.log")) {
            Ok(started) => started,
            Err(e) => {
                let _ = server.kill();
                let _ = server.wait();
                return Err(e);
            }
        };
    let url = format!("{base}/mcp/{token}");
    *guard = Some(McpTunnel {
        server,
        cloudflared,
        url: url.clone(),
    });
    Ok(url)
}

/// Stops the tunnel and its MCP server. No-op if not running.
#[tauri::command]
pub fn mcp_tunnel_stop(app: tauri::AppHandle) -> Result<(), String> {
    let state = app.state::<McpTunnelState>();
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(tunnel) = guard.take() {
        tunnel.kill();
    }
    Ok(())
}

/// The running tunnel's URL, or `None` (reaping it if either child died).
#[tauri::command]
pub fn mcp_tunnel_status(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let state = app.state::<McpTunnelState>();
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;
    if let Some(tunnel) = guard.as_mut() {
        if tunnel.alive() {
            return Ok(Some(tunnel.url.clone()));
        }
    }
    if let Some(dead) = guard.take() {
        dead.kill();
    }
    Ok(None)
}

/// Stops the tunnel and forgets its secret, so any link handed out before
/// stops working. The next `mcp_tunnel_start` makes a new one.
#[tauri::command]
pub fn mcp_tunnel_new_link(app: tauri::AppHandle) -> Result<(), String> {
    mcp_tunnel_stop(app.clone())?;
    let app_data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    match fs::remove_file(app_data_dir.join("mcp-tunnel-token")) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

#[derive(serde::Serialize)]
pub struct McpStdioCommand {
    /// Absolute path to this exact install's bundled Node binary — not a
    /// bare "node", so a host (Claude Code, Claude Desktop) never falls back
    /// to whatever system Node the user happens to have, which may not be
    /// ABI-compatible with the native `better-sqlite3` module bundled
    /// alongside it (see `find_bundled_node_bin`).
    pub node_path: String,
    /// Absolute path to the bundled `stdio.js` entrypoint. Together with
    /// `node_path`, this is a full `command + arg` a host can register
    /// directly — no repo clone, no `npm run mcp`, no Node install of the
    /// user's own required.
    pub stdio_path: String,
    /// This install's real `app.db`, as a `file:` URL — same value
    /// `spawn_mcp_server`'s release branch passes via `env("DATABASE_URL",
    /// ...)`. A host that spawns `stdio.js` directly bypasses that Rust
    /// code entirely, so without this the process falls back to
    /// `src/mcp/db.ts`'s dotenv/`./prisma/dev.db` default — the wrong
    /// database for an end user with no `.env` at all. Callers must set
    /// this as an env var on the process they register (e.g. `claude mcp
    /// add --env DATABASE_URL=...` or `claude_desktop_config.json`'s `env`
    /// field), not just pass it as an argument.
    pub database_url: String,
}

/// Resolves this install's bundled stdio entrypoint so an external MCP host
/// can be pointed at it directly, independent of this repo/a dev checkout.
/// Errors in dev (`tauri dev` never bundles `resources/next/mcp/`, see
/// `spawn_mcp_server`'s debug/release split) — callers fall back to the
/// `npm run mcp` dev workflow when this errors.
#[tauri::command]
pub fn mcp_server_stdio_command(app: tauri::AppHandle) -> Result<McpStdioCommand, String> {
    // Outside apps can't run the sandboxed Node.
    crate::refuse_in_app_store()?;
    resolve_stdio_command(&app)
}

fn resolve_stdio_command(app: &tauri::AppHandle) -> Result<McpStdioCommand, String> {
    let resource_dir = bundled_resource_dir(app).map_err(|e| e.to_string())?;
    let mcp_dir = find_bundled_mcp_dir(&resource_dir)?;
    let node_bin = find_bundled_node_bin(&mcp_dir)?;
    let app_data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let database_url = format!("file:{}", app_data_dir.join("app.db").display());

    Ok(McpStdioCommand {
        node_path: node_bin.display().to_string(),
        stdio_path: mcp_dir.join("stdio.js").display().to_string(),
        database_url,
    })
}

/// Writes a stable launcher at `~/.udaan/bin/udaan-mcp` that runs this
/// install's bundled Node + `stdio.js` with the right `DATABASE_URL`. The
/// GitHub-hosted plugin's `.mcp.json` can't carry per-machine paths, so it
/// points at this fixed location instead; the launcher is rewritten on every
/// launch because those paths change after an app update or move.
pub fn install_mcp_launcher(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let cmd = resolve_stdio_command(app)?;
    let dir = app
        .path()
        .home_dir()
        .map_err(|e| e.to_string())?
        .join(".udaan")
        .join("bin");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    #[cfg(not(windows))]
    let sq = |s: &str| s.replace('\'', "'\\''");
    #[cfg(not(windows))]
    let (path, content) = (
        dir.join("udaan-mcp"),
        format!(
            "#!/bin/sh\n# Written by Udaan on every launch — edits are overwritten.\nexport DATABASE_URL='{}'\nexec '{}' '{}' \"$@\"\n",
            sq(&cmd.database_url),
            sq(&cmd.node_path),
            sq(&cmd.stdio_path)
        ),
    );
    #[cfg(windows)]
    let (path, content) = (
        dir.join("udaan-mcp.cmd"),
        format!(
            "@echo off\r\nchcp 65001 >nul\r\nrem Written by Udaan on every launch - edits are overwritten.\r\nset \"DATABASE_URL={}\"\r\n\"{}\" \"{}\" %*\r\n",
            cmd.database_url, cmd.node_path, cmd.stdio_path
        ),
    );

    if fs::read_to_string(&path).ok().as_deref() == Some(&content) {
        return Ok(path);
    }
    fs::write(&path, &content).map_err(|e| e.to_string())?;

    #[cfg(not(windows))]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&path, fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())?;
    }

    Ok(path)
}

/// Name the server is registered under in a host's config. Matches the
/// GitHub-hosted plugin's own `udaan` entry.
const HOST_SERVER_NAME: &str = "udaan";

/// Adds (or refreshes) `mcpServers.udaan` in a Claude Desktop config,
/// keeping every other key. Refuses to touch a file that isn't valid JSON —
/// overwriting it would wipe the user's other servers.
fn merge_claude_config(existing: Option<&str>, launcher: &str) -> Result<String, String> {
    let mut root: serde_json::Value = match existing.map(str::trim) {
        None | Some("") => serde_json::json!({}),
        Some(text) => serde_json::from_str(text).map_err(|e| {
            format!(
                "Claude Desktop's config isn't valid JSON ({e}) — fix or remove it, then try again"
            )
        })?,
    };
    let obj = root
        .as_object_mut()
        .ok_or("Claude Desktop's config isn't a JSON object")?;
    let servers = obj
        .entry("mcpServers")
        .or_insert_with(|| serde_json::json!({}))
        .as_object_mut()
        .ok_or("`mcpServers` in Claude Desktop's config isn't an object")?;
    servers.insert(
        HOST_SERVER_NAME.into(),
        serde_json::json!({ "command": launcher }),
    );
    serde_json::to_string_pretty(&root).map_err(|e| e.to_string())
}

/// Appends a `[mcp_servers.udaan]` table to a Codex `config.toml` unless one
/// is already there. Returns `None` when nothing needs to change.
// ponytail: plain string append, no TOML crate — an existing udaan entry is
// left as-is; switch to toml_edit if it ever needs updating in place.
fn merge_codex_config(existing: Option<&str>, launcher: &str) -> Option<String> {
    let current = existing.unwrap_or("");
    let header = format!("[mcp_servers.{HOST_SERVER_NAME}]");
    if current.lines().any(|l| l.trim() == header) {
        return None;
    }
    // TOML basic string: escape backslashes (Windows paths) and quotes.
    let escaped = launcher.replace('\\', "\\\\").replace('"', "\\\"");
    let sep = if current.is_empty() || current.ends_with('\n') {
        ""
    } else {
        "\n"
    };
    Some(format!(
        "{current}{sep}\n{header}\ncommand = \"{escaped}\"\n"
    ))
}

/// The host's current config, `None` only when there is no file yet. Any other
/// failure is an error: treating it as empty would overwrite the user's settings.
fn read_host_config(path: &Path) -> Result<Option<String>, String> {
    match fs::read_to_string(path) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!(
            "Udaan couldn't read {} ({e}), so it changed nothing",
            path.display()
        )),
    }
}

fn write_host_config(path: &Path, content: &str) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    fs::write(path, content).map_err(|e| e.to_string())
}

/// One-click "Connect Claude Desktop": registers the stable launcher written
/// by `install_mcp_launcher`, so the entry survives app updates and moves.
#[tauri::command]
pub fn connect_claude_desktop(app: tauri::AppHandle) -> Result<(), String> {
    crate::refuse_in_app_store()?;
    let launcher = install_mcp_launcher(&app)?;
    let path = app
        .path()
        .config_dir()
        .map_err(|e| e.to_string())?
        .join("Claude")
        .join("claude_desktop_config.json");
    let existing = read_host_config(&path)?;
    let merged = merge_claude_config(existing.as_deref(), &launcher.display().to_string())?;
    write_host_config(&path, &merged)
}

/// One-click "Connect Codex" (Codex runs on a ChatGPT plan). Returns false
/// when an entry already existed.
#[tauri::command]
pub fn connect_codex(app: tauri::AppHandle) -> Result<bool, String> {
    crate::refuse_in_app_store()?;
    let launcher = install_mcp_launcher(&app)?;
    let path = app
        .path()
        .home_dir()
        .map_err(|e| e.to_string())?
        .join(".codex")
        .join("config.toml");
    let existing = read_host_config(&path)?;
    match merge_codex_config(existing.as_deref(), &launcher.display().to_string()) {
        None => Ok(false),
        Some(merged) => write_host_config(&path, &merged).map(|_| true),
    }
}

/// True when a Claude Desktop config registers the `udaan` server.
fn claude_config_has_udaan(text: &str) -> bool {
    serde_json::from_str::<serde_json::Value>(text)
        .ok()
        .is_some_and(|v| v["mcpServers"].get(HOST_SERVER_NAME).is_some())
}

/// True when a Codex `config.toml` has a `[mcp_servers.udaan]` table. Same
/// line match as `merge_codex_config`.
fn codex_config_has_udaan(text: &str) -> bool {
    let header = format!("[mcp_servers.{HOST_SERVER_NAME}]");
    text.lines().any(|l| l.trim() == header)
}

/// Which assistants have Udaan registered right now, read from their own
/// config files (so removing the entry there is reflected here). Names match
/// the Settings buttons: "Claude Desktop", "Codex".
#[tauri::command]
pub fn connected_hosts(app: tauri::AppHandle) -> Vec<String> {
    let mut hosts = Vec::new();
    let claude = app
        .path()
        .config_dir()
        .ok()
        .map(|d| d.join("Claude").join("claude_desktop_config.json"))
        .and_then(|p| fs::read_to_string(p).ok());
    if claude.as_deref().is_some_and(claude_config_has_udaan) {
        hosts.push("Claude Desktop".to_string());
    }
    let codex = app
        .path()
        .home_dir()
        .ok()
        .map(|d| d.join(".codex").join("config.toml"))
        .and_then(|p| fs::read_to_string(p).ok());
    if codex.as_deref().is_some_and(codex_config_has_udaan) {
        hosts.push("Codex".to_string());
    }
    hosts
}

#[cfg(test)]
mod host_config_tests {
    use super::*;

    #[test]
    fn detects_udaan_in_host_configs() {
        let claude = merge_claude_config(None, "/l").unwrap();
        assert!(claude_config_has_udaan(&claude));
        assert!(!claude_config_has_udaan(r#"{"mcpServers":{"other":{}}}"#));
        assert!(!claude_config_has_udaan("{not json"));

        let codex = merge_codex_config(None, "/l").unwrap();
        assert!(codex_config_has_udaan(&codex));
        assert!(!codex_config_has_udaan("[mcp_servers.other]\n"));
    }

    #[test]
    fn unreadable_host_config_is_an_error_not_empty() {
        let path = std::env::temp_dir().join(format!("udaan-host-config-{}", std::process::id()));
        let _ = fs::remove_file(&path);
        assert_eq!(read_host_config(&path), Ok(None));
        fs::write(&path, [b'{', 0xff, b'}']).unwrap();
        assert!(read_host_config(&path).is_err());
        fs::write(&path, "{}").unwrap();
        assert_eq!(read_host_config(&path), Ok(Some("{}".into())));
        fs::remove_file(&path).unwrap();
    }

    #[test]
    fn claude_config_created_and_merged() {
        let fresh = merge_claude_config(None, "/l").unwrap();
        assert!(fresh.contains("\"udaan\"") && fresh.contains("/l"));

        let existing = r#"{"mcpServers":{"other":{"command":"x"}},"theme":"dark"}"#;
        let v: serde_json::Value =
            serde_json::from_str(&merge_claude_config(Some(existing), "/l").unwrap()).unwrap();
        assert_eq!(v["mcpServers"]["other"]["command"], "x");
        assert_eq!(v["mcpServers"]["udaan"]["command"], "/l");
        assert_eq!(v["theme"], "dark");

        assert!(merge_claude_config(Some("{not json"), "/l").is_err());
    }

    #[test]
    fn tunnel_url_parsed_from_cloudflared_banner() {
        assert_eq!(
            parse_tunnel_url("2026-12-14T10:00:00Z INF |  https://calm-fox-12.trycloudflare.com                    |"),
            Some("https://calm-fox-12.trycloudflare.com".to_string())
        );
        assert_eq!(
            parse_tunnel_url("Requesting new quick Tunnel on trycloudflare.com..."),
            None
        );
        assert_eq!(
            parse_tunnel_url(
                "ERR failed to request quick Tunnel: Post \"https://api.trycloudflare.com/tunnel\""
            ),
            None
        );
    }

    #[test]
    fn codex_config_appended_once() {
        let fresh = merge_codex_config(None, "C:\\u\\udaan-mcp.cmd").unwrap();
        assert!(fresh.contains("[mcp_servers.udaan]"));
        assert!(fresh.contains("command = \"C:\\\\u\\\\udaan-mcp.cmd\""));

        let existing = "model = \"o3\"";
        let merged = merge_codex_config(Some(existing), "/l").unwrap();
        assert!(merged.starts_with("model = \"o3\"\n"));
        assert!(merge_codex_config(Some(&merged), "/l").is_none());
    }
}
