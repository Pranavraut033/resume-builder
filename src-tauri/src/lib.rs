use std::{
    fs, io,
    net::TcpStream,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};

use tauri::{Manager, Runtime, WebviewUrl};

mod keychain;
mod mcp_server;

/// The store build has its own port so it never attaches to a direct-download
/// Udaan that is already running.
const APP_PORT: u16 = if cfg!(feature = "appstore") { 3029 } else { 3009 };

/// The store handles updates, and the sandbox blocks what these commands do.
pub(crate) fn refuse_in_app_store() -> Result<(), String> {
    if cfg!(feature = "appstore") {
        return Err("Not available in the App Store version".into());
    }
    Ok(())
}

struct NextServerState(Mutex<Option<Child>>);

/// Kills every server this app started and waits until each is gone. The next
/// instance (a restart, an update) needs port 3009 free, or its bind races a
/// still-open socket and the app exits before its window ever appears; and
/// Windows can't replace the files of a program that is still running.
fn stop_servers<R: Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(state) = app.try_state::<NextServerState>() {
        if let Ok(mut guard) = state.0.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
    if let Some(state) = app.try_state::<mcp_server::McpTunnelState>() {
        if let Ok(mut guard) = state.0.lock() {
            if let Some(tunnel) = guard.take() {
                tunnel.kill();
            }
        }
    }
    if let Some(state) = app.try_state::<mcp_server::McpServerState>() {
        if let Ok(mut guard) = state.0.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

/// Stops the servers when Tauri drops it, see `stop_servers_on_cleanup`.
struct StopServersOnDrop<R: Runtime>(tauri::AppHandle<R>);

impl<R: Runtime> tauri::Resource for StopServersOnDrop<R> {}

impl<R: Runtime> Drop for StopServersOnDrop<R> {
    fn drop(&mut self) {
        stop_servers(&self.0);
    }
}

/// On Windows the updater starts the installer and calls `process::exit`, so
/// `RunEvent::Exit` never fires. Right before that it runs
/// `cleanup_before_exit`, which drops the app's resources, this one included.
fn stop_servers_on_cleanup<R: Runtime>(app: &tauri::AppHandle<R>) {
    app.resources_table().add(StopServersOnDrop(app.clone()));
}

/// Name of the bundled Node binary: `node.exe` on Windows, `node` elsewhere.
pub(crate) const NODE_EXE: &str = if cfg!(windows) { "node.exe" } else { "node" };

/// On Windows, Tauri returns this path with a `\\?\` prefix, and Node cannot
/// run a script from such a path. A no-op on other systems.
pub(crate) fn bundled_resource_dir(app: &tauri::AppHandle) -> tauri::Result<PathBuf> {
    Ok(dunce::simplified(&app.path().resource_dir()?).to_path_buf())
}

/// A `Command` that opens no console window on Windows. Closing that window
/// would kill the server running in it.
pub(crate) fn hidden_command(bin: &Path) -> Command {
    #[allow(unused_mut)]
    let mut command = Command::new(bin);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}

pub(crate) fn wait_for_local_server(host: &str, port: u16, timeout: Duration) -> bool {
    let address = format!("{host}:{port}");
    let start = Instant::now();

    while start.elapsed() < timeout {
        if TcpStream::connect(&address).is_ok() {
            return true;
        }
        thread::sleep(Duration::from_millis(200));
    }

    false
}

fn spawn_bundled_next_server(
    resource_dir: PathBuf,
    db_path: &Path,
    log_file: &Path,
) -> Result<Child, String> {
    let candidate_dirs = [
        resource_dir.join("next"),
        resource_dir.join("resources").join("next"),
    ];

    let server_dir = candidate_dirs
        .iter()
        .find(|dir| dir.join("server.js").exists())
        .cloned();

    let Some(server_dir) = server_dir else {
        let checked_paths = candidate_dirs
            .iter()
            .map(|dir| dir.join("server.js").display().to_string())
            .collect::<Vec<_>>()
            .join(", ");

        return Err(format!(
            "Bundled Next server entrypoint not found. Checked: {checked_paths}"
        ));
    };

    // End users aren't expected to have Node installed, so we don't search
    // their system for it (that also made native-module ABI compatibility
    // (better-sqlite3) a footgun — see docs/DEBUGGING.md). Instead
    // scripts/prepareTauriServer.mjs bundles the exact Node binary its own
    // build ran under, guaranteeing an ABI match by construction.
    let node_bin = server_dir.join("node-bin").join(NODE_EXE);
    if !node_bin.exists() {
        return Err(format!(
            "Bundled Node runtime not found at {}. Run `npm run tauri build` (which runs scripts/prepareTauriServer.mjs) rather than invoking cargo/tauri directly.",
            node_bin.display()
        ));
    }

    let database_url = format!("file:{}", db_path.display());

    // Next.js server logs (including unhandled Server Action errors) go
    // here instead of Stdio::null() so they're recoverable after install
    // — see docs/DEBUGGING.md.
    let stdout_file = fs::File::create(log_file).map_err(|e| e.to_string())?;
    let stderr_file = stdout_file.try_clone().map_err(|e| e.to_string())?;

    hidden_command(&node_bin)
        .arg("server.js")
        .current_dir(&server_dir)
        .env("HOSTNAME", "127.0.0.1")
        .env("PORT", APP_PORT.to_string())
        .env("NODE_ENV", "production")
        // Absolute path outside the app bundle so the database survives
        // app updates, which replace the bundle (and any relative-path
        // db file inside it) wholesale.
        .env("DATABASE_URL", &database_url)
        .stdout(Stdio::from(stdout_file))
        .stderr(Stdio::from(stderr_file))
        .spawn()
        .map_err(|e| format!("Failed to spawn bundled node ({}): {e}", node_bin.display()))
}

/// A fresh app-data dir has no `app.db`. If the Next server creates it
/// itself (via better-sqlite3's open-or-create), it comes back with zero
/// tables and every Server Action fails with "table does not exist" — see
/// docs/DEBUGGING.md. Seed it from the already-migrated template DB bundled
/// alongside the server (see scripts/prepareTauriServer.mjs) instead.
fn seed_database_if_missing(resource_dir: &Path, db_path: &Path) -> Result<(), String> {
    if db_path.exists() {
        return Ok(());
    }

    let candidate_templates = [
        resource_dir.join("next").join("app-template.db"),
        resource_dir
            .join("resources")
            .join("next")
            .join("app-template.db"),
    ];

    let template = candidate_templates
        .iter()
        .find(|path| path.exists())
        .ok_or_else(|| {
            format!(
                "Database template not found. Checked: {}",
                candidate_templates
                    .iter()
                    .map(|p| p.display().to_string())
                    .collect::<Vec<_>>()
                    .join(", ")
            )
        })?;

    fs::copy(template, db_path)
        .map_err(|e| format!("Failed to seed database from template: {e}"))?;
    Ok(())
}

/// App updates replace the bundle (and its fresh app-template.db) but never
/// touch the user's existing app.db, so a schema change (e.g. a new column)
/// ships in the code while already-installed users' databases stay on the
/// old shape — see migrate-app-db.mjs, which does the actual diff-and-ALTER
/// against app-template.db as the source of truth. Runs on every launch
/// (harmless no-op once db_path is already current, including right after
/// seed_database_if_missing on a fresh install).
fn sync_database_schema(resource_dir: &Path, db_path: &Path) -> Result<(), String> {
    let candidate_dirs = [
        resource_dir.join("next"),
        resource_dir.join("resources").join("next"),
    ];

    let server_dir = candidate_dirs
        .iter()
        .find(|dir| dir.join("migrate-app-db.mjs").exists())
        .ok_or_else(|| {
            format!(
                "migrate-app-db.mjs not found. Checked: {}",
                candidate_dirs
                    .iter()
                    .map(|d| d.join("migrate-app-db.mjs").display().to_string())
                    .collect::<Vec<_>>()
                    .join(", ")
            )
        })?;

    let node_bin = server_dir.join("node-bin").join(NODE_EXE);
    let template_path = server_dir.join("app-template.db");

    let output = hidden_command(&node_bin)
        .arg("migrate-app-db.mjs")
        .arg(&template_path)
        .arg(db_path)
        .current_dir(server_dir)
        .output()
        .map_err(|e| format!("Failed to run migrate-app-db.mjs: {e}"))?;

    if !output.status.success() {
        return Err(format!(
            "migrate-app-db.mjs failed: {}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }

    Ok(())
}

/// Strip `com.apple.quarantine` off our own .app bundle.
///
/// The app is only ad-hoc signed (no Developer ID / notarization), so Gatekeeper
/// approval is per-cdhash and every update produces a new one. Worse, macOS
/// propagates the quarantine xattr from the running (quarantined) process to
/// every file it writes — so the updater's freshly extracted bundle inherits it
/// and launches as "damaged", forcing a manual reinstall. Clearing the xattr on
/// launch stops the propagation; clearing it again after an update install heals
/// the bundle the updater just wrote.
///
/// ponytail: this is the free workaround. The real fix is a $99/yr Developer ID
/// cert + notarytool in release.yml — do that and this can be deleted.
#[tauri::command]
fn clear_quarantine() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        // .../Udaan.app/Contents/MacOS/app -> .../Udaan.app
        let bundle = exe
            .ancestors()
            .nth(3)
            .filter(|p| p.extension().is_some_and(|e| e == "app"))
            .ok_or("not running from an .app bundle")?;

        let status = Command::new("/usr/bin/xattr")
            .args(["-dr", "com.apple.quarantine"])
            .arg(bundle)
            .status()
            .map_err(|e| format!("failed to run xattr: {e}"))?;

        if !status.success() {
            return Err(format!("xattr exited with {status}"));
        }
    }
    Ok(())
}

/// Manual fallback for when the in-place updater fails or the user would
/// rather do it by hand: fetch the GitHub release for `version`, download the
/// asset matching this platform to a temp dir, strip quarantine on macOS, and
/// open it (mounts the DMG / runs the installer / reveals the AppImage).
/// Queries the GitHub API for the asset list rather than reconstructing the
/// filename, so a bundler naming change can't silently 404 this path.
#[tauri::command]
async fn download_installer(app: tauri::AppHandle, version: String) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    refuse_in_app_store()?;

    let repo = env!("CARGO_PKG_REPOSITORY")
        .trim_start_matches("https://github.com/")
        .trim_end_matches(".git")
        .trim_end_matches('/');

    let api_url = format!("https://api.github.com/repos/{repo}/releases/tags/v{version}");

    let output = Command::new("curl")
        .args(["-fsSL", "-H", "User-Agent: Udaan-updater", &api_url])
        .output()
        .map_err(|e| format!("failed to run curl: {e}"))?;
    if !output.status.success() {
        return Err(format!(
            "failed to fetch release info: {}",
            String::from_utf8_lossy(&output.stderr)
        ));
    }

    let release: serde_json::Value =
        serde_json::from_slice(&output.stdout).map_err(|e| format!("bad release JSON: {e}"))?;
    let assets = release["assets"]
        .as_array()
        .ok_or("release has no assets")?;

    // ponytail: substring match on the asset name, same approach the release
    // workflow uses to tell macOS x86_64 apart from aarch64 ("x64" vs
    // "aarch64" in the filename, not the Rust target triple).
    let want: &[&str] = if cfg!(all(target_os = "macos", target_arch = "aarch64")) {
        &[".dmg", "aarch64"]
    } else if cfg!(target_os = "macos") {
        &[".dmg", "x64"]
    } else if cfg!(target_os = "windows") {
        &["-setup.exe"]
    } else {
        &[".AppImage"]
    };

    let asset = assets
        .iter()
        .find(|a| {
            let name = a["name"].as_str().unwrap_or("");
            want.iter().all(|needle| name.contains(needle))
        })
        .ok_or_else(|| format!("no matching installer asset found for v{version}"))?;

    let name = asset["name"].as_str().ok_or("asset has no name")?;
    let download_url = asset["browser_download_url"]
        .as_str()
        .ok_or("asset has no download URL")?;

    let dest = std::env::temp_dir().join(name);

    let status = Command::new("curl")
        .args(["-fL", "--retry", "2", "-o"])
        .arg(&dest)
        .arg(download_url)
        .status()
        .map_err(|e| format!("failed to run curl: {e}"))?;
    if !status.success() {
        return Err(format!("download failed: curl exited with {status}"));
    }

    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("/usr/bin/xattr")
            .args(["-dr", "com.apple.quarantine"])
            .arg(&dest)
            .status();
    }

    app.opener()
        .open_path(dest.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("failed to open installer: {e}"))?;

    Ok(dest.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init());
    #[cfg(not(feature = "appstore"))]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    let app = builder
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        // Captures tauri-plugin-updater's own log::debug!/error! output (e.g.
        // "app installation needs admin privileges", install IO errors) which
        // was previously going nowhere — see the Finished-vs-installed trap
        // documented on clear_quarantine/download_installer.
        .plugin(
            tauri_plugin_log::Builder::new()
                .target(tauri_plugin_log::Target::new(
                    tauri_plugin_log::TargetKind::LogDir {
                        file_name: Some("rust".into()),
                    },
                ))
                .build(),
        )
        .setup(|app| {
            let mut next_server_child = None;

            if !cfg!(debug_assertions) {
                #[cfg(not(feature = "appstore"))]
                if let Err(e) = clear_quarantine() {
                    eprintln!("could not clear quarantine on own bundle: {e}");
                }

                let resource_dir = bundled_resource_dir(app.handle()).map_err(|_| {
                    io::Error::new(
                        io::ErrorKind::NotFound,
                        "could not resolve resource directory",
                    )
                })?;

                let app_data_dir = app.path().app_data_dir().map_err(|_| {
                    io::Error::new(
                        io::ErrorKind::NotFound,
                        "could not resolve app data directory",
                    )
                })?;
                fs::create_dir_all(&app_data_dir)?;
                let db_path = app_data_dir.join("app.db");
                seed_database_if_missing(&resource_dir, &db_path).map_err(io::Error::other)?;
                sync_database_schema(&resource_dir, &db_path).map_err(io::Error::other)?;

                let logs_dir = app_data_dir.join("logs");
                fs::create_dir_all(&logs_dir)?;
                let server_log_path = logs_dir.join("server.log");

                let child = spawn_bundled_next_server(resource_dir, &db_path, &server_log_path)
                    .map_err(io::Error::other)?;

                if !wait_for_local_server("127.0.0.1", APP_PORT, Duration::from_secs(30)) {
                    return Err(io::Error::new(
                        io::ErrorKind::TimedOut,
                        format!("Timed out waiting for local Next server on 127.0.0.1:{APP_PORT}"),
                    )
                    .into());
                }

                next_server_child = Some(child);

                #[cfg(not(feature = "appstore"))]
                if let Err(e) = mcp_server::install_mcp_launcher(app.handle()) {
                    eprintln!("could not install MCP launcher: {e}");
                }
            }

            app.manage(NextServerState(Mutex::new(next_server_child)));

            // Unlike NextServerState, this is never populated here — the MCP
            // server only starts when the user turns the Settings toggle on
            // (mcp_server::mcp_server_start), in both dev and release.
            app.manage(mcp_server::McpServerState(Mutex::new(None)));
            app.manage(mcp_server::McpTunnelState(Mutex::new(None)));
            stop_servers_on_cleanup(app.handle());

            let mut window_config = app
                .config()
                .app
                .windows
                .first()
                .ok_or_else(|| {
                    io::Error::new(io::ErrorKind::NotFound, "No window configuration found")
                })?
                .clone();

            if cfg!(debug_assertions) {
                // ponytail: config's window.url is the release-mode bundled-server
                // port (3009); dev mode never spawns that server (see above), so
                // point at devUrl (3008) instead of hitting whatever else is on 3009.
                let dev_url = app.config().build.dev_url.clone().ok_or_else(|| {
                    io::Error::new(io::ErrorKind::NotFound, "No devUrl configured")
                })?;
                window_config.url = WebviewUrl::External(dev_url);
            }

            tauri::WebviewWindowBuilder::from_config(app, &window_config)?.build()?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            clear_quarantine,
            download_installer,
            keychain::get_or_create_master_key,
            mcp_server::mcp_server_start,
            mcp_server::mcp_server_stop,
            mcp_server::mcp_server_status,
            mcp_server::mcp_server_stdio_command,
            mcp_server::connect_claude_desktop,
            mcp_server::connect_codex,
            mcp_server::connected_hosts,
            mcp_server::mcp_tunnel_start,
            mcp_server::mcp_tunnel_stop,
            mcp_server::mcp_tunnel_status,
            mcp_server::mcp_tunnel_new_link,
        ])
        .build(tauri::generate_context!())
        .unwrap_or_else(|error| {
            eprintln!("error building tauri application: {error}");
            std::process::exit(1);
        });

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            stop_servers(app_handle);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The Windows updater's only call into the app before `process::exit` is
    /// `cleanup_before_exit`, so that alone has to stop the servers.
    #[test]
    fn cleanup_before_exit_stops_the_servers() {
        let (bin, args): (&str, &[&str]) = if cfg!(windows) {
            ("ping", &["-n", "60", "127.0.0.1"])
        } else {
            ("sleep", &["60"])
        };
        let spawn = || {
            Command::new(bin)
                .args(args)
                .stdout(Stdio::null())
                .spawn()
                .unwrap()
        };
        let app = tauri::test::mock_app();
        app.manage(NextServerState(Mutex::new(Some(spawn()))));
        app.manage(mcp_server::McpServerState(Mutex::new(Some(spawn()))));
        app.manage(mcp_server::McpTunnelState(Mutex::new(None)));
        stop_servers_on_cleanup(app.handle());
        assert!(app.state::<NextServerState>().0.lock().unwrap().is_some());

        app.handle().cleanup_before_exit();

        // Taken out of the state only to be killed and waited for.
        assert!(app.state::<NextServerState>().0.lock().unwrap().is_none());
        let mcp = app.state::<mcp_server::McpServerState>();
        assert!(mcp.0.lock().unwrap().is_none());
    }
}
