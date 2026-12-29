use std::sync::Mutex;
use std::time::{Duration, Instant};

use semver::Version;
use serde::{Deserialize, Serialize};
use tauri::{ipc::Channel, Manager, State, WebviewWindow};
use tauri_plugin_updater::{Update, UpdaterExt};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::oneshot;

const RELEASES_API: &str = "https://api.github.com/repos/zekuuu/clario/releases?per_page=30";
const RELEASES_PAGE: &str = "https://github.com/zekuuu/clario/releases";
const MAX_PACKAGE_BYTES: u64 = 250 * 1024 * 1024;

#[derive(Default)]
pub struct UpdateState {
    checked: Option<Update>,
    downloaded: Option<Vec<u8>>,
    cancelling: Option<oneshot::Sender<()>>,
    checking: bool,
    downloading: bool,
}

pub type Updates = Mutex<UpdateState>;

#[derive(Deserialize)]
struct Asset {
    name: String,
    size: u64,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    assets: Vec<Asset>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    version: String,
    notes: String,
    preview: bool,
    size: u64,
    /// Installs without an administrator prompt, so it may run by itself.
    personal: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    downloaded: u64,
    total: Option<u64>,
}

/// People see the plain message; the technical cause goes to stderr.
fn failed(step: &str, error: impl std::fmt::Display, message: &str) -> String {
    eprintln!("{step} failed: {error}");
    message.into()
}

/// True when setup registered this copy for the current Windows account only.
#[cfg(windows)]
fn installed_for_me() -> bool {
    let registered = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Clario")
        .and_then(|key| key.get_value::<String, _>("InstallLocation"));
    let folder = std::env::current_exe().ok().and_then(|exe| exe.parent().map(|dir| dir.to_path_buf()));
    match (registered, folder) {
        (Ok(registered), Some(folder)) => {
            registered.trim_matches('"').trim_end_matches('\\').eq_ignore_ascii_case(&folder.to_string_lossy())
        }
        _ => false,
    }
}

#[cfg(not(windows))]
fn installed_for_me() -> bool {
    false
}

fn require_main(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == "main" && !cfg!(debug_assertions) {
        Ok(())
    } else {
        Err("You can update Clario from the installed Windows app.".into())
    }
}

fn newest_release(
    releases: Vec<Release>,
    current: &Version,
    include_previews: bool,
) -> Option<(Version, Release)> {
    releases
        .into_iter()
        .filter(|release| !release.draft && (include_previews || !release.prerelease))
        .filter_map(|release| {
            let version = Version::parse(release.tag_name.strip_prefix('v')?).ok()?;
            (version > *current && (include_previews || version.pre.is_empty()))
                .then_some((version, release))
        })
        .max_by(|a, b| a.0.cmp(&b.0))
}

async fn fetch_update(
    window: &WebviewWindow,
    include_previews: bool,
) -> Result<Option<(UpdateInfo, Update)>, String> {
    // GitHub is contacted when the user checks, and at startup and every few hours unless automatic checks are off.
    let current = window.app_handle().package_info().version.clone();
    #[allow(deprecated)]
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    let releases: Vec<Release> = reqwest::Client::builder()
        .user_agent(format!("Clario/{current}"))
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| error.to_string())?
        .get(RELEASES_API)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|_| "Could not check for updates. Check your internet connection and try again.".to_string())?
        .error_for_status()
        .map_err(|_| "Could not check for updates right now. Try again later.".to_string())?
        .json()
        .await
        .map_err(|_| "Could not check for updates right now. Try again later.".to_string())?;

    let Some((version, release)) = newest_release(releases, &current, include_previews) else {
        return Ok(None);
    };
    let filename = format!("Clario_{version}_x64-setup.exe");
    let size = release.assets.iter().find(|asset| asset.name == filename)
        .map(|asset| asset.size)
        .ok_or_else(|| "A new version is coming but is not ready to download yet. Try again later.".to_string())?;
    if size == 0 || size > MAX_PACKAGE_BYTES || !release.assets.iter().any(|asset| asset.name == "latest.json") {
        return Err("A new version is coming but is not ready to download yet. Try again later.".into());
    }

    let base = format!("{RELEASES_PAGE}/download/v{version}");
    let manifest = format!("{base}/latest.json").parse().map_err(|_| "Could not check for updates right now. Try again later.")?;
    let app = window.app_handle().clone();
    let mut update = window.app_handle()
        .updater_builder()
        .endpoints(vec![manifest]).map_err(|error| error.to_string())?
        .timeout(Duration::from_secs(20))
        // No setup window for a personal install. An all-users install shows a progress bar, because
        // Windows has to ask for permission and any problem must be visible. Both reopen Clario.
        .installer_args(if installed_for_me() { ["/S", "/R"] } else { ["/P", "/R"] })
        .on_before_exit(move || {
            // The Windows updater exits the process directly. Stop our own sidecar first.
            if let Ok(mut child) = app.state::<super::Backend>().0.lock() {
                if let Some(mut process) = child.take() {
                    super::stop_backend(&mut process);
                }
            }
        })
        .build().map_err(|error| error.to_string())?
        .check().await.map_err(|error| failed("update check", error, "Could not check for updates right now. Try again later."))?
        .ok_or_else(|| "This update could not be confirmed as safe, so it was not offered. Try again later.".to_string())?;

    if update.version != version.to_string()
        || update.download_url.as_str() != format!("{base}/{filename}")
    {
        return Err("This update could not be confirmed as safe, so it was not offered. Try again later.".into());
    }
    update.timeout = Some(Duration::from_secs(600));
    let notes = update.body.clone().unwrap_or_default().chars().take(8000).collect();
    Ok(Some((UpdateInfo { version: update.version.clone(), notes, preview: release.prerelease, size, personal: installed_for_me() }, update)))
}

#[tauri::command]
pub async fn check_update(
    window: WebviewWindow,
    state: State<'_, Updates>,
    include_previews: bool,
) -> Result<Option<UpdateInfo>, String> {
    require_main(&window)?;
    {
        let mut state = state.lock().map_err(|_| "Updates are not working right now. Restart Clario and try again.")?;
        if state.checking || state.downloading {
            return Err("Clario is already working on an update.".into());
        }
        state.checking = true;
        state.checked = None;
        state.downloaded = None;
    }
    let result = fetch_update(&window, include_previews).await;
    let mut state = state.lock().map_err(|_| "Updates are not working right now. Restart Clario and try again.")?;
    state.checking = false;
    match result? {
        Some((info, update)) => {
            state.checked = Some(update);
            Ok(Some(info))
        }
        None => Ok(None),
    }
}

#[tauri::command]
pub async fn download_update(
    window: WebviewWindow,
    state: State<'_, Updates>,
    progress: Channel<DownloadProgress>,
) -> Result<bool, String> {
    require_main(&window)?;
    let (update, mut cancelled) = {
        let mut state = state.lock().map_err(|_| "Updates are not working right now. Restart Clario and try again.")?;
        if state.checking || state.downloading {
            return Err("Clario is already working on an update.".into());
        }
        let update = state.checked.clone().ok_or("Check for updates first.")?;
        let (cancel, cancelled) = oneshot::channel();
        state.cancelling = Some(cancel);
        state.downloading = true;
        state.downloaded = None;
        (update, cancelled)
    };
    let mut downloaded = 0_u64;
    let mut reported = Instant::now();
    let result = tokio::select! {
        result = update.download(
            |bytes, total| {
                downloaded = downloaded.saturating_add(bytes as u64);
                // Thousands of small chunks would make the window fall behind the real download.
                if reported.elapsed() >= Duration::from_millis(100) || total == Some(downloaded) {
                    reported = Instant::now();
                    let _ = progress.send(DownloadProgress { downloaded, total });
                }
            },
            || {},
        ) => result.map(Some).map_err(|error| failed("update download", error, "The update could not be downloaded or did not pass its safety check. Try again.")),
        _ = &mut cancelled => Ok(None),
    };
    let mut state = state.lock().map_err(|_| "Updates are not working right now. Restart Clario and try again.")?;
    state.cancelling = None;
    state.downloading = false;
    state.downloaded = result?;
    Ok(state.downloaded.is_some())
}

#[tauri::command]
pub fn cancel_update_download(window: WebviewWindow, state: State<'_, Updates>) -> Result<(), String> {
    require_main(&window)?;
    let mut state = state.lock().map_err(|_| "Updates are not working right now. Restart Clario and try again.")?;
    if let Some(cancel) = state.cancelling.take() {
        // The asynchronous download clears the active flag after it finishes.
        let _ = cancel.send(());
    }
    Ok(())
}

#[tauri::command]
pub async fn install_update(window: WebviewWindow, state: State<'_, Updates>) -> Result<(), String> {
    require_main(&window)?;
    let (update, bytes) = {
        let mut state = state.lock().map_err(|_| "Updates are not working right now. Restart Clario and try again.")?;
        if state.checking || state.downloading {
            return Err("Wait for the update download to finish.".into());
        }
        let update = state.checked.clone().ok_or("Check for updates first.")?;
        let bytes = state.downloaded.take().ok_or("Download the update first.")?;
        (update, bytes)
    };
    // Setup asks for the highest rights available, so Windows would show an administrator prompt for a
    // personal install that needs none. This runs it with the rights Clario already has.
    if installed_for_me() {
        std::env::set_var(super::COMPAT_LAYER, "RunAsInvoker");
    }
    let result = update.restart_after_install(false).install(&bytes);
    if let Err(error) = result {
        std::env::remove_var(super::COMPAT_LAYER);
        state.lock().map_err(|_| "Updates are not working right now. Restart Clario and try again.")?.downloaded = Some(bytes);
        return Err(failed("update install", error, "The installer could not be opened. Try again."));
    }
    Ok(())
}

#[tauri::command]
pub fn open_release_page(window: WebviewWindow) -> Result<(), String> {
    require_main(&window)?;
    window.app_handle().opener().open_url(RELEASES_PAGE, None::<&str>).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_installation_folder(window: WebviewWindow) -> Result<(), String> {
    require_main(&window)?;
    let executable = std::env::current_exe().map_err(|error| error.to_string())?;
    let parent = executable.parent().ok_or("The program folder could not be found.")?;
    window.app_handle().opener().open_path(parent.to_string_lossy(), None::<&str>).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_data_folder(window: WebviewWindow) -> Result<(), String> {
    require_main(&window)?;
    let data = std::env::var_os("CLARIO_DATA_DIRECTORY")
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::var_os("LOCALAPPDATA").map(|root| std::path::PathBuf::from(root).join("Clario").join("data")))
        .ok_or("Your data folder could not be found.")?;
    if !data.is_dir() {
        return Err("Your data folder has not been created yet.".into());
    }
    window.app_handle().opener().open_path(data.to_string_lossy(), None::<&str>).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_uninstaller(window: WebviewWindow) -> Result<(), String> {
    require_main(&window)?;
    let executable = std::env::current_exe().map_err(|error| error.to_string())?;
    let folder = executable.parent().ok_or("The program folder could not be found.")?;
    let uninstaller = folder.join("uninstall.exe");
    if !uninstaller.is_file() {
        return Err("The uninstaller could not be found. Remove Clario from Installed apps in Windows Settings.".into());
    }
    window.app_handle().opener().open_path(uninstaller.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())?;
    window.app_handle().exit(0);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, draft: bool, prerelease: bool) -> Release {
        Release { tag_name: tag.into(), draft, prerelease, assets: vec![] }
    }

    #[test]
    fn updates_use_semver_and_respect_preview_choice() {
        let list = || vec![release("v0.1.10", false, false), release("v0.1.2", false, false),
            release("v0.2.0", true, false), release("v0.1.11", false, true), release("invalid", false, false)];
        let current = Version::parse("0.1.1").unwrap();
        assert_eq!(newest_release(list(), &current, false).unwrap().0.to_string(), "0.1.10");
        assert_eq!(newest_release(list(), &current, true).unwrap().0.to_string(), "0.1.11");
        assert!(newest_release(list(), &Version::parse("0.2.0").unwrap(), true).is_none());
        // Pre-release users get the first stable version without turning on previews.
        let stable = vec![release("v0.1.2", false, true), release("v1.0.0", false, false)];
        assert_eq!(newest_release(stable, &Version::parse("0.1.2").unwrap(), false).unwrap().0.to_string(), "1.0.0");
    }
}
