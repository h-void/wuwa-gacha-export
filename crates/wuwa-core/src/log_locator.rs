use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::types::{LogSource, SavedLogLocation};

fn normalize_game_dir_to_log_paths(candidate: &str) -> Vec<PathBuf> {
    let cleaned = candidate
        .trim()
        .trim_matches(|c| c == '"' || c == '\'');
    if cleaned.is_empty() {
        return Vec::new();
    }

    let path = PathBuf::from(cleaned);
    if path
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.eq_ignore_ascii_case("client.log"))
    {
        return vec![path];
    }

    vec![
        path.join("Client").join("Saved").join("Logs").join("Client.log"),
        path.join("Wuthering Waves Game")
            .join("Client")
            .join("Saved")
            .join("Logs")
            .join("Client.log"),
    ]
}

fn file_mtime_ms(path: &Path) -> Option<u64> {
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() {
        return None;
    }
    let modified = meta.modified().ok()?;
    let dur = modified.duration_since(UNIX_EPOCH).ok()?;
    Some(dur.as_millis() as u64)
}

#[cfg(windows)]
fn query_windows_registry_paths() -> Vec<String> {
    use winreg::RegKey;
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ};

    let subkeys = [
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\KRInstall Wuthering Waves",
        ),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\KRInstall Wuthering Waves",
        ),
        (
            HKEY_CURRENT_USER,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\KRInstall Wuthering Waves",
        ),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\KRInstall Wuthering Waves Overseas",
        ),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\KRInstall Wuthering Waves Overseas",
        ),
        (
            HKEY_CURRENT_USER,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\KRInstall Wuthering Waves Overseas",
        ),
    ];

    let mut found = Vec::new();
    for (hive, subkey) in subkeys {
        if let Ok(key) = RegKey::predef(hive).open_subkey_with_flags(subkey, KEY_READ)
            && let Ok(install_path) = key.get_value::<String, _>("InstallPath")
        {
            let trimmed = install_path.trim().to_string();
            if !trimmed.is_empty() {
                found.push(trimmed);
            }
        }
    }
    found
}

#[cfg(windows)]
fn query_windows_running_process_paths() -> Vec<String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let output = Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "(Get-Process -Name 'Client-Win64-Shipping' -ErrorAction SilentlyContinue).Path",
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    let Ok(out) = output else {
        return Vec::new();
    };
    let stdout = String::from_utf8_lossy(&out.stdout);
    let mut paths = Vec::new();
    for line in stdout.lines() {
        let exe_path = line.trim();
        if exe_path.is_empty() {
            continue;
        }
        let lower = exe_path.to_ascii_lowercase();
        if let Some(idx) = lower.rfind(r"\client\binaries\")
            && idx > 0
        {
            paths.push(exe_path[..idx].to_string());
        }
    }
    paths
}

#[cfg(windows)]
fn windows_common_game_dirs() -> Vec<String> {
    let drives = ['C', 'D', 'E', 'F', 'G'];
    let relative_dirs = [
        r"Wuthering Waves\Wuthering Waves Game",
        r"Program Files\Wuthering Waves\Wuthering Waves Game",
        r"Program Files (x86)\Steam\steamapps\common\Wuthering Waves\Wuthering Waves Game",
        r"SteamLibrary\steamapps\common\Wuthering Waves\Wuthering Waves Game",
        r"Program Files\Epic Games\WutheringWavesj3oWh\Wuthering Waves Game",
        r"WeGameApps\rail_apps\Wuthering Waves\Wuthering Waves Game",
        r"WeGameApps\rail_apps\鸣潮\Wuthering Waves Game",
        r"鸣潮\Wuthering Waves Game",
    ];
    let mut out = Vec::new();
    for drive in drives {
        for rel in relative_dirs {
            out.push(format!("{drive}:\\{rel}"));
        }
    }
    out
}

#[cfg(target_os = "macos")]
fn macos_candidate_logs() -> Vec<String> {
    let Some(home) = dirs::home_dir() else {
        return Vec::new();
    };
    let mut candidates = vec![
        home.join("Library/Containers/com.kurogame.wutheringwaves.global/Data/Library/Logs/Client/Client.log"),
        home.join("Library/Client/Saved/Logs/Client.log"),
        home.join("Library/Logs/Client/Client.log"),
    ];

    let containers_dir = home.join("Library/Containers");
    if let Ok(entries) = std::fs::read_dir(&containers_dir) {
        for entry in entries.flatten() {
            if let Some(name) = entry.file_name().to_str() {
                let lower = name.to_ascii_lowercase();
                if lower.contains("wutheringwaves") || lower.contains("kurogame") {
                    candidates.push(entry.path().join("Data/Library/Logs/Client/Client.log"));
                    candidates.push(entry.path().join("Data/Library/Client/Saved/Logs/Client.log"));
                }
            }
        }
    }

    candidates
        .into_iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

#[cfg(all(not(windows), not(target_os = "macos")))]
fn linux_candidate_logs() -> Vec<String> {
    let Some(home) = dirs::home_dir() else {
        return Vec::new();
    };
    vec![
        home.join(".local/share/Steam/steamapps/common/Wuthering Waves/Wuthering Waves Game/Client/Saved/Logs/Client.log")
            .to_string_lossy()
            .into_owned(),
    ]
}

/// Discovers all existing Wuthering Waves `Client.log` files on this machine,
/// sorted from most recently modified to oldest.
pub fn locate_client_logs(saved_paths: &[String]) -> Vec<SavedLogLocation> {
    let mut results: HashMap<String, SavedLogLocation> = HashMap::new();

    let mut consider = |raw_candidate: &str, source: LogSource| {
        for log_path in normalize_game_dir_to_log_paths(raw_candidate) {
            let path_str = log_path.to_string_lossy().into_owned();
            let key = if cfg!(windows) {
                path_str.to_ascii_lowercase()
            } else {
                path_str.clone()
            };
            if results.contains_key(&key) {
                continue;
            }
            if let Some(mtime_ms) = file_mtime_ms(&log_path) {
                results.insert(
                    key,
                    SavedLogLocation {
                        path: path_str,
                        source,
                        mtime_ms,
                    },
                );
            }
        }
    };

    for saved in saved_paths {
        consider(saved, LogSource::Setting);
    }

    #[cfg(windows)]
    {
        for p in query_windows_running_process_paths() {
            consider(&p, LogSource::Process);
        }
        for p in query_windows_registry_paths() {
            consider(&p, LogSource::Registry);
        }
        for p in windows_common_game_dirs() {
            consider(&p, LogSource::Common);
        }
    }

    #[cfg(target_os = "macos")]
    {
        for p in macos_candidate_logs() {
            consider(&p, LogSource::Macos);
        }
    }

    #[cfg(all(not(windows), not(target_os = "macos")))]
    {
        for p in linux_candidate_logs() {
            consider(&p, LogSource::Common);
        }
    }

    let mut list: Vec<SavedLogLocation> = results.into_values().collect();
    list.sort_by_key(|a| std::cmp::Reverse(a.mtime_ms));
    list
}

/// Reads `Client.log` safely even while the game client holds it open for writing.
pub fn read_log_buffer_safely(log_path: &Path) -> Result<Vec<u8>, std::io::Error> {
    match std::fs::read(log_path) {
        Ok(bytes) => Ok(bytes),
        Err(orig_err) => {
            let nonce = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let tmp_path = std::env::temp_dir().join(format!("wuwa-gacha-log-{nonce}.log"));
            let copy_res = std::fs::copy(log_path, &tmp_path).and_then(|_| std::fs::read(&tmp_path));
            let _ = std::fs::remove_file(&tmp_path);
            copy_res.map_err(|_| orig_err)
        }
    }
}
