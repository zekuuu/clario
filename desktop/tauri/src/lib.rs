mod updates;

use std::net::{SocketAddr, TcpStream};
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::Duration;

use tauri::{Manager, RunEvent};

/// Must match the backend default port, the frontend API URL, and the CSP `connect-src`.
const BACKEND_ADDR: &str = "127.0.0.1:8766";
/// Set only while an update starts setup, and never passed on to programs Clario opens.
const COMPAT_LAYER: &str = "__COMPAT_LAYER";
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// The sidecar process this app started (None in dev, or when a backend was already running).
struct Backend(Mutex<Option<Child>>);
struct SessionToken(String);

#[tauri::command]
fn backend_session_token(window: tauri::WebviewWindow, token: tauri::State<'_, SessionToken>) -> Result<String, String> {
    if window.label() != "main" || cfg!(debug_assertions) {
        return Err("Clario could not start properly. Restart Clario.".into());
    }
    Ok(token.0.clone())
}

fn backend_ready() -> bool {
    let addr: SocketAddr = BACKEND_ADDR.parse().expect("valid backend address");
    // uvicorn only accepts connections once the app has finished starting up.
    TcpStream::connect_timeout(&addr, Duration::from_millis(300)).is_ok()
}

#[tauri::command]
fn restart_backend(window: tauri::WebviewWindow, state: tauri::State<'_, Backend>, token: tauri::State<'_, SessionToken>) -> Result<(), String> {
    if window.label() != "main" || cfg!(debug_assertions) {
        return Ok(());
    }
    let mut child = state.0.lock().map_err(|_| "Clario could not start properly. Restart Clario.")?;
    if let Some(process) = child.as_mut() {
        if process.try_wait().map_err(|error| error.to_string())?.is_none() {
            return Ok(());
        }
    }
    if backend_ready() {
        return Err("Another program is stopping Clario from starting. Close other copies of Clario or restart your PC, then try again.".into());
    }
    *child = Some(spawn_backend(&token.0).map_err(|error| error.to_string())?);
    Ok(())
}

/// Tauri copies `externalBin` sidecars next to the main executable without the target-triple suffix.
fn spawn_backend(token: &str) -> std::io::Result<Child> {
    let exe = std::env::current_exe()?;
    let dir = exe
        .parent()
        .ok_or_else(|| std::io::Error::new(std::io::ErrorKind::NotFound, "executable has no parent directory"))?;
    let binary = dir.join(if cfg!(windows) { "clario-backend.exe" } else { "clario-backend" });

    let mut command = Command::new(binary);
    // The backend exits on its own if this process dies without running the exit handler.
    command.arg("--parent-pid").arg(std::process::id().to_string());
    command.env("CLARIO_SESSION_TOKEN", token);
    command.env("CLARIO_HOST", "127.0.0.1");
    command.env("CLARIO_PORT", "8766");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command.spawn()
}

/// A PyInstaller one-file build runs as a bootloader plus a child interpreter, so kill the whole tree.
fn stop_backend(child: &mut Child) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("taskkill")
            .args(["/PID", &child.id().to_string(), "/T", "/F"])
            .creation_flags(CREATE_NO_WINDOW)
            .status();
    }
    let _ = child.kill();
    let _ = child.wait();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    std::env::remove_var(COMPAT_LAYER);
    let app = tauri::Builder::default()
        // One app per user. A second launch (e.g. the installer's "Run Clario" plus the Start menu) used to
        // start a second backend that lost the port race; closing the first window then took the shared
        // backend down with it and left the other window with "backend not reachable".
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .manage(updates::Updates::default())
        .manage(Backend(Mutex::new(None)))
        .manage(SessionToken(format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple())))
        .invoke_handler(tauri::generate_handler![
            backend_session_token, restart_backend,
            updates::check_update, updates::download_update, updates::cancel_update_download,
            updates::install_update, updates::open_release_page,
            updates::open_installation_folder, updates::open_data_folder, updates::open_uninstaller
        ])
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let icon = tauri::image::Image::from_bytes(include_bytes!("../icons/icon.png"))?;
                window.set_icon(icon)?;
            }

            // In development run-dev.ps1 owns the backend (with --reload); only release builds start the sidecar.
            if !cfg!(debug_assertions) && !backend_ready() {
                match spawn_backend(&app.state::<SessionToken>().0) {
                    Ok(child) => *app.state::<Backend>().0.lock().expect("backend state") = Some(child),
                    Err(error) => eprintln!("failed to start the Clario backend: {error}"),
                }
            }

            // Show the window straight away: a cold backend start can take ~40 s, and a hidden window made
            // people think the app had not opened. The UI shows "Starting Clario…" until /health answers.
            if let Some(window) = app.get_webview_window("main") {
                window.show()?;
                window.set_focus()?;
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build desktop application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let child = app_handle.state::<Backend>().0.lock().ok().and_then(|mut guard| guard.take());
            if let Some(mut child) = child {
                stop_backend(&mut child);
            }
        }
    });
}
