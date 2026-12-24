use std::sync::Mutex;
use std::time::Duration;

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
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    downloaded: u64,
    total: Option<u64>,
}

fn require_main(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == "main" && !cfg!(debug_assertions) {
        Ok(())
    } else {
        Err("Updates are available in the installed Clario desktop app.".into())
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
    // GitHub is contacted only when the user checks or opts into startup checks.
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
        .map_err(|_| "Could not connect to GitHub. Check your connection and try again.".to_string())?
        .error_for_status()
        .map_err(|error| format!("GitHub update check failed: {error}"))?
        .json()
        .await
        .map_err(|_| "GitHub returned an invalid release list.".to_string())?;

    let Some((version, release)) = newest_release(releases, &current, include_previews) else {
        return Ok(None);
    };
    let filename = format!("Clario_{version}_x64-setup.exe");
    let size = release.assets.iter().find(|asset| asset.name == filename)
        .map(|asset| asset.size)
        .ok_or_else(|| "A newer release exists but its Windows setup is not available yet.".to_string())?;
    if size == 0 || size > MAX_PACKAGE_BYTES || !release.assets.iter().any(|asset| asset.name == "latest.json") {
        return Err("A newer release exists, but its signed update package is unavailable. Visit the releases page.".into());
    }

    let base = format!("{RELEASES_PAGE}/download/v{version}");
    let manifest = format!("{base}/latest.json").parse().map_err(|_| "Invalid update endpoint.")?;
    let app = window.app_handle().clone();
    let mut update = window.app_handle()
        .updater_builder()
        .endpoints(vec![manifest]).map_err(|error| error.to_string())?
        .timeout(Duration::from_secs(20))
        .on_before_exit(move || {
            // The Windows updater exits the process directly. Stop our own sidecar first.
            if let Ok(mut child) = app.state::<super::Backend>().0.lock() {
                if let Some(mut process) = child.take() {
                    super::stop_backend(&mut process);
                }
            }
        })
        .build().map_err(|error| error.to_string())?
        .check().await.map_err(|error| format!("Could not check the signed update: {error}"))?
        .ok_or_else(|| "The update manifest does not match the published release.".to_string())?;

    if update.version != version.to_string()
        || update.download_url.as_str() != format!("{base}/{filename}")
    {
        return Err("The update manifest does not match the published installer.".into());
    }
    update.timeout = Some(Duration::from_secs(600));
    let notes = update.body.clone().unwrap_or_default().chars().take(8000).collect();
    Ok(Some((UpdateInfo { version: update.version.clone(), notes, preview: release.prerelease, size }, update)))
}

#[tauri::command]
pub async fn check_update(
    window: WebviewWindow,
    state: State<'_, Updates>,
    include_previews: bool,
) -> Result<Option<UpdateInfo>, String> {
    require_main(&window)?;
    {
        let mut state = state.lock().map_err(|_| "Update state unavailable.")?;
        if state.checking || state.downloading {
            return Err("An update operation is already running.".into());
        }
        state.checking = true;
        state.checked = None;
        state.downloaded = None;
    }
    let result = fetch_update(&window, include_previews).await;
    let mut state = state.lock().map_err(|_| "Update state unavailable.")?;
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
        let mut state = state.lock().map_err(|_| "Update state unavailable.")?;
        if state.checking || state.downloading {
            return Err("An update operation is already running.".into());
        }
        let update = state.checked.clone().ok_or("Check for updates first.")?;
        let (cancel, cancelled) = oneshot::channel();
        state.cancelling = Some(cancel);
        state.downloading = true;
        state.downloaded = None;
        (update, cancelled)
    };
    let mut downloaded = 0_u64;
    let result = tokio::select! {
        result = update.download(
            |bytes, total| {
                downloaded = downloaded.saturating_add(bytes as u64);
                let _ = progress.send(DownloadProgress { downloaded, total });
            },
            || {},
        ) => result.map(Some).map_err(|error| format!("Update download or signature verification failed: {error}")),
        _ = &mut cancelled => Ok(None),
    };
    let mut state = state.lock().map_err(|_| "Update state unavailable.")?;
    state.cancelling = None;
    state.downloading = false;
    state.downloaded = result?;
    Ok(state.downloaded.is_some())
}

#[tauri::command]
pub fn cancel_update_download(window: WebviewWindow, state: State<'_, Updates>) -> Result<(), String> {
    require_main(&window)?;
    let mut state = state.lock().map_err(|_| "Update state unavailable.")?;
    if let Some(cancel) = state.cancelling.take() {
        // The asynchronous download clears the active flag after it finishes.
        let _ = cancel.send(());
    }
    Ok(())
}

#[tauri::command]
pub fn discard_update(window: WebviewWindow, state: State<'_, Updates>) -> Result<(), String> {
    require_main(&window)?;
    let mut state = state.lock().map_err(|_| "Update state unavailable.")?;
    if state.checking || state.downloading {
        return Err("Cancel the current operation first.".into());
    }
    state.downloaded = None;
    Ok(())
}

#[tauri::command]
pub async fn install_update(window: WebviewWindow, state: State<'_, Updates>) -> Result<(), String> {
    require_main(&window)?;
    let (update, bytes) = {
        let mut state = state.lock().map_err(|_| "Update state unavailable.")?;
        if state.checking || state.downloading {
            return Err("Wait for the update download to finish.".into());
        }
        let update = state.checked.clone().ok_or("Check for updates first.")?;
        let bytes = state.downloaded.take().ok_or("Download the signed update first.")?;
        (update, bytes)
    };
    // The interactive Windows installer offers its own final confirmation and launch choice.
    let result = update.restart_after_install(false).install(&bytes);
    if let Err(error) = result {
        state.lock().map_err(|_| "Update state unavailable.")?.downloaded = Some(bytes);
        return Err(format!("Could not start the signed installer: {error}"));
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
    let parent = executable.parent().ok_or("Installation folder unavailable.")?;
    window.app_handle().opener().open_path(parent.to_string_lossy(), None::<&str>).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_data_folder(window: WebviewWindow) -> Result<(), String> {
    require_main(&window)?;
    let data = std::env::var_os("CLARIO_DATA_DIRECTORY")
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::var_os("LOCALAPPDATA").map(|root| std::path::PathBuf::from(root).join("Clario").join("data")))
        .ok_or("Data folder unavailable.")?;
    if !data.is_dir() {
        return Err("The data folder has not been created yet.".into());
    }
    window.app_handle().opener().open_path(data.to_string_lossy(), None::<&str>).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn open_uninstaller(window: WebviewWindow) -> Result<(), String> {
    require_main(&window)?;
    let executable = std::env::current_exe().map_err(|error| error.to_string())?;
    let folder = executable.parent().ok_or("Installation folder unavailable.")?;
    let uninstaller = folder.join("uninstall.exe");
    if !uninstaller.is_file() {
        return Err("The registered Windows uninstaller could not be found. Use Installed Apps to remove Clario.".into());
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
    }
}
