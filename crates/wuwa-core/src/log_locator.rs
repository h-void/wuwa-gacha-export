use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::types::{LogSource, SavedLogLocation};

const CLIENT_LOG_REL: [&str; 4] = ["Client", "Saved", "Logs", "Client.log"];
const GLOBAL_DEBUG_LOG_REL: [&str; 8] = [
    "Client",
    "Binaries",
    "Win64",
    "ThirdParty",
    "KrPcSdk_Global",
    "KRSDKRes",
    "KRSDKWebView",
    "debug.log",
];
const CN_DEBUG_LOG_REL: [&str; 8] = [
    "Client",
    "Binaries",
    "Win64",
    "ThirdParty",
    "KrPcSdk_Main",
    "KRSDKRes",
    "KRSDKWebView",
    "debug.log",
];

#[cfg(any(not(windows), test))]
const MAX_TREE_SCAN_DEPTH: usize = 8;
#[cfg(any(not(windows), test))]
const MAX_TREE_DIRS_VISITED: usize = 4_000;

fn join_rel(base: &Path, parts: &[&str]) -> PathBuf {
    parts.iter().fold(base.to_path_buf(), |acc, p| acc.join(p))
}

fn candidate_logs_under_game_root(root: &Path) -> [PathBuf; 3] {
    [
        join_rel(root, &CLIENT_LOG_REL),
        join_rel(root, &GLOBAL_DEBUG_LOG_REL),
        join_rel(root, &CN_DEBUG_LOG_REL),
    ]
}

fn is_direct_log_filename(path: &Path) -> bool {
    path.file_name().and_then(|n| n.to_str()).is_some_and(|n| {
        n.eq_ignore_ascii_case("client.log") || n.eq_ignore_ascii_case("debug.log")
    })
}

fn is_client_log_path(path: &str) -> bool {
    Path::new(path)
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.eq_ignore_ascii_case("client.log"))
}

fn normalize_game_dir_to_log_paths(candidate: &str) -> Vec<PathBuf> {
    let cleaned = candidate.trim().trim_matches(|c| c == '"' || c == '\'');
    if cleaned.is_empty() {
        return Vec::new();
    }

    let path = PathBuf::from(cleaned);
    if is_direct_log_filename(&path) {
        return vec![path];
    }

    let roots = [
        path.clone(),
        path.join("Wuthering Waves Game"),
        path.join("Content"),
        path.join("Wuthering Waves").join("Content"),
        path.join("Wuthering Waves").join("Wuthering Waves Game"),
    ];

    let mut out = Vec::with_capacity(roots.len() * 3);
    for root in roots {
        out.extend(candidate_logs_under_game_root(&root));
    }
    out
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

fn extract_vdf_quoted_pair(line: &str) -> Option<(String, Option<String>)> {
    let bytes = line.as_bytes();
    let mut parts = Vec::with_capacity(2);
    let mut i = 0;

    while i < bytes.len() && parts.len() < 2 {
        while i < bytes.len() && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= bytes.len() {
            break;
        }
        if i + 1 < bytes.len() && bytes[i] == b'/' && bytes[i + 1] == b'/' {
            break;
        }
        if bytes[i] != b'"' {
            break;
        }
        i += 1;
        let mut token = String::new();
        let mut closed = false;
        while i < bytes.len() {
            if bytes[i] == b'\\' && i + 1 < bytes.len() {
                let next = bytes[i + 1];
                if next == b'\\' || next == b'"' {
                    token.push(next as char);
                    i += 2;
                    continue;
                }
            }
            if bytes[i] == b'"' {
                i += 1;
                closed = true;
                break;
            }
            if let Some(ch) = line[i..].chars().next() {
                token.push(ch);
                i += ch.len_utf8();
            } else {
                break;
            }
        }
        if !closed {
            return None;
        }
        parts.push(token);
    }

    match parts.len() {
        0 => None,
        1 => Some((parts.remove(0), None)),
        _ => {
            let value = parts.remove(1);
            let key = parts.remove(0);
            Some((key, Some(value)))
        }
    }
}

/// Parses Steam's `libraryfolders.vdf` (both modern `"path"` blocks and legacy
/// numeric library entries) and returns deduplicated library root paths.
pub fn parse_steam_library_folders_vdf(content: &str) -> Vec<String> {
    let mut libraries = Vec::new();
    let mut seen = HashSet::new();
    let mut brace_depth: usize = 0;
    let mut pending_apps_block = false;
    let mut apps_block_depth: Option<usize> = None;

    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with("//") {
            continue;
        }

        if let Some((key, value)) = extract_vdf_quoted_pair(line) {
            if value.is_none() && key.eq_ignore_ascii_case("apps") {
                pending_apps_block = true;
            } else if let Some(val) = value {
                let trimmed_val = val.trim();
                let in_apps = apps_block_depth.is_some();
                let is_path_key = key.eq_ignore_ascii_case("path");
                let is_legacy_library_entry = !in_apps
                    && !key.is_empty()
                    && key.bytes().all(|b| b.is_ascii_digit())
                    && (trimmed_val.contains('/') || trimmed_val.contains('\\'));

                if !trimmed_val.is_empty()
                    && (is_path_key || is_legacy_library_entry)
                    && seen.insert(trimmed_val.to_string())
                {
                    libraries.push(trimmed_val.to_string());
                }
            }
        }

        for ch in line.chars() {
            match ch {
                '{' => {
                    brace_depth += 1;
                    if pending_apps_block {
                        apps_block_depth = Some(brace_depth);
                        pending_apps_block = false;
                    }
                }
                '}' => {
                    if apps_block_depth == Some(brace_depth) {
                        apps_block_depth = None;
                    }
                    brace_depth = brace_depth.saturating_sub(1);
                    pending_apps_block = false;
                }
                _ => {}
            }
        }
    }

    libraries
}

fn has_parent_traversal_segment(raw: &str) -> bool {
    raw.split(['\\', '/']).any(|seg| seg == "..")
}

/// Parses a Windows PC Xbox `.GamingRoot` file (`RGBX` header + UInt32 count +
/// null-terminated UTF-16LE paths relative to `drive_root`, e.g. `C:\`).
/// Rejects malformed headers, UNC paths, parent traversal, and cross-drive paths.
pub fn parse_xbox_gaming_root(bytes: &[u8], drive_root: &str) -> Vec<String> {
    if bytes.len() < 10 || &bytes[0..4] != b"RGBX" {
        return Vec::new();
    }

    let location_count = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]);
    if location_count == 0 || location_count >= u8::MAX as u32 {
        return Vec::new();
    }

    let drive_chars: Vec<char> = drive_root.trim().chars().collect();
    if drive_chars.len() < 2 || !drive_chars[0].is_ascii_alphabetic() || drive_chars[1] != ':' {
        return Vec::new();
    }
    let drive_letter = drive_chars[0].to_ascii_uppercase();
    let normalized_drive_root = format!("{drive_letter}:\\");

    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let mut offset = 8usize;

    for _ in 0..location_count {
        let mut terminator = None;
        let mut i = offset;
        while i + 1 < bytes.len() {
            if bytes[i] == 0 && bytes[i + 1] == 0 {
                terminator = Some(i);
                break;
            }
            i += 2;
        }

        let Some(end) = terminator else {
            break;
        };
        if end <= offset {
            break;
        }

        let utf16: Vec<u16> = bytes[offset..end]
            .as_chunks::<2>()
            .0
            .iter()
            .map(|&chunk| u16::from_le_bytes(chunk))
            .collect();
        offset = end + 2;

        let Ok(raw_location) = String::from_utf16(&utf16) else {
            continue;
        };
        let trimmed = raw_location.trim();
        if trimmed.is_empty()
            || trimmed.starts_with(r"\\")
            || trimmed.starts_with("//")
            || has_parent_traversal_segment(trimmed)
        {
            continue;
        }

        let loc_chars: Vec<char> = trimmed.chars().collect();
        let resolved = if loc_chars.len() >= 3
            && loc_chars[0].is_ascii_alphabetic()
            && loc_chars[1] == ':'
            && (loc_chars[2] == '\\' || loc_chars[2] == '/')
        {
            if !loc_chars[0].eq_ignore_ascii_case(&drive_letter) {
                continue;
            }
            let rest = trimmed[3..]
                .replace('/', "\\")
                .trim_matches('\\')
                .to_string();
            if rest.is_empty() {
                format!("{drive_letter}:")
            } else {
                format!("{normalized_drive_root}{rest}")
            }
        } else {
            let rel = trimmed.replace('/', "\\").trim_matches('\\').to_string();
            if rel.is_empty() {
                continue;
            }
            format!("{normalized_drive_root}{rel}")
        };

        let key = resolved.to_ascii_lowercase();
        if seen.insert(key) {
            out.push(resolved);
        }
    }

    out
}

fn read_steam_library_paths_from_root(steam_root: &Path) -> Vec<PathBuf> {
    let mut libs = Vec::new();
    let mut seen = HashSet::new();

    for config in [
        steam_root.join("steamapps").join("libraryfolders.vdf"),
        steam_root.join("config").join("libraryfolders.vdf"),
    ] {
        let Ok(content) = std::fs::read_to_string(&config) else {
            continue;
        };
        for raw_lib in parse_steam_library_folders_vdf(&content) {
            let key = if cfg!(windows) {
                raw_lib.to_ascii_lowercase()
            } else {
                raw_lib.clone()
            };
            if seen.insert(key) {
                libs.push(PathBuf::from(raw_lib));
            }
        }
    }

    libs
}

#[cfg(any(not(windows), test))]
fn should_skip_subdir(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    matches!(
        lower.as_str(),
        "client"
            | "paks"
            | "shaders"
            | "shadercache"
            | "movies"
            | "audio"
            | "node_modules"
            | ".git"
            | "dosdevices"
            | "system32"
            | "syswow64"
            | "winsxs"
            | "temp"
            | "cache"
            | "caches"
            | "downloads"
    )
}

/// Walks a candidate root (Steam library, Wine prefix, CrossOver/Whisky bottle)
/// with bounded depth and directory cap, probing for canonical `Client.log` and
/// KRSDK `debug.log` layouts without descending into heavy asset directories.
#[cfg(any(not(windows), test))]
fn collect_logs_from_tree(root: &Path, max_depth: usize, out: &mut Vec<PathBuf>) {
    if !root.is_dir() {
        return;
    }

    let mut visited_dirs: HashSet<PathBuf> = HashSet::new();
    let mut stack: Vec<(PathBuf, usize)> = vec![(root.to_path_buf(), 0)];
    let mut dirs_visited = 0usize;

    while let Some((dir, depth)) = stack.pop() {
        if dirs_visited >= MAX_TREE_DIRS_VISITED {
            break;
        }
        let canonical = std::fs::canonicalize(&dir).unwrap_or_else(|_| dir.clone());
        if !visited_dirs.insert(canonical) {
            continue;
        }
        dirs_visited += 1;

        for candidate in candidate_logs_under_game_root(&dir) {
            if candidate.is_file() {
                out.push(candidate);
            }
        }

        if depth >= max_depth {
            continue;
        }

        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let entry_path = entry.path();
            if !entry_path.is_dir() {
                continue;
            }
            if let Some(name) = entry.file_name().to_str()
                && should_skip_subdir(name)
            {
                continue;
            }
            stack.push((entry_path, depth + 1));
        }
    }
}

#[cfg(windows)]
fn existing_windows_drives() -> Vec<char> {
    ('A'..='Z')
        .filter(|drive| Path::new(&format!("{drive}:\\")).exists())
        .collect()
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
fn query_windows_steam_library_paths() -> Vec<String> {
    use winreg::RegKey;
    use winreg::enums::{HKEY_CURRENT_USER, KEY_READ};

    let mut steam_roots = Vec::new();
    if let Ok(key) =
        RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(r"Software\Valve\Steam", KEY_READ)
        && let Ok(steam_path) = key.get_value::<String, _>("SteamPath")
    {
        let trimmed = steam_path.trim().replace('/', "\\");
        if !trimmed.is_empty() {
            steam_roots.push(PathBuf::from(trimmed));
        }
    }

    for drive in existing_windows_drives() {
        for rel in [
            r"Program Files (x86)\Steam",
            r"Program Files\Steam",
            r"Steam",
            r"Games\Steam",
        ] {
            let root = PathBuf::from(format!("{drive}:\\{rel}"));
            if root.is_dir() {
                steam_roots.push(root);
            }
        }
    }

    let mut out = Vec::new();
    for steam_root in steam_roots {
        for lib in read_steam_library_paths_from_root(&steam_root) {
            out.push(
                lib.join("steamapps")
                    .join("common")
                    .join("Wuthering Waves")
                    .to_string_lossy()
                    .into_owned(),
            );
        }
    }
    out
}

#[cfg(windows)]
fn query_windows_xbox_paths() -> Vec<String> {
    let mut out = Vec::new();
    for drive in existing_windows_drives() {
        let drive_root = format!("{drive}:\\");
        let gaming_root = PathBuf::from(format!("{drive_root}.GamingRoot"));
        if let Ok(bytes) = std::fs::read(&gaming_root) {
            for loc in parse_xbox_gaming_root(&bytes, &drive_root) {
                out.push(format!(r"{loc}\Wuthering Waves\Content"));
            }
        }
        out.push(format!(r"{drive_root}XboxGames\Wuthering Waves\Content"));
    }
    out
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
    let relative_dirs = [
        r"Wuthering Waves\Wuthering Waves Game",
        r"Wuthering Waves Game",
        r"Games\Wuthering Waves\Wuthering Waves Game",
        r"Games\Wuthering Waves Game",
        r"Program Files\Wuthering Waves\Wuthering Waves Game",
        r"Program Files (x86)\Wuthering Waves\Wuthering Waves Game",
        r"Program Files (x86)\Steam\steamapps\common\Wuthering Waves\Wuthering Waves Game",
        r"Program Files\Steam\steamapps\common\Wuthering Waves\Wuthering Waves Game",
        r"Games\Steam\steamapps\common\Wuthering Waves\Wuthering Waves Game",
        r"Steam\steamapps\common\Wuthering Waves\Wuthering Waves Game",
        r"SteamLibrary\steamapps\common\Wuthering Waves\Wuthering Waves Game",
        r"Program Files\Epic Games\WutheringWavesj3oFh\Wuthering Waves Game",
        r"Program Files (x86)\Epic Games\WutheringWavesj3oFh\Wuthering Waves Game",
        r"WeGameApps\rail_apps\Wuthering Waves\Wuthering Waves Game",
        r"WeGameApps\rail_apps\鸣潮\Wuthering Waves Game",
        r"鸣潮\Wuthering Waves Game",
    ];
    let mut out = Vec::new();
    for drive in existing_windows_drives() {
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
                    candidates.push(
                        entry
                            .path()
                            .join("Data/Library/Client/Saved/Logs/Client.log"),
                    );
                }
            }
        }
    }

    let mut discovery_roots = vec![
        home.join("Library/Application Support/CrossOver/Bottles"),
        home.join("Library/Application Support/CrossOver/OtherBottles"),
        home.join("Library/Containers/com.isaacmarovitz.Whisky/Bottles"),
        home.join("Library/Containers/Whisky/Bottles"),
        PathBuf::from("/SteamLibrary"),
    ];

    let steam_root = home.join("Library/Application Support/Steam");
    if steam_root.is_dir() {
        discovery_roots.push(steam_root.join("steamapps/common"));
        for lib in read_steam_library_paths_from_root(&steam_root) {
            discovery_roots.push(lib.join("steamapps/common"));
            discovery_roots.push(lib);
        }
    }

    for root in discovery_roots {
        collect_logs_from_tree(&root, MAX_TREE_SCAN_DEPTH, &mut candidates);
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

    let xdg_data_home = std::env::var_os("XDG_DATA_HOME")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| home.join(".local/share"));

    let steam_roots = [
        home.join(".steam/debian-installation"),
        home.join(".steam/steam"),
        home.join(".steam/root"),
        xdg_data_home.join("Steam"),
        home.join("Steam"),
        home.join(".var/app/com.valvesoftware.Steam/.local/share/Steam"),
        home.join(".var/app/com.valvesoftware.Steam/.steam/steam"),
        home.join(".var/app/com.valvesoftware.Steam/data/Steam"),
        home.join("snap/steam/common/.local/share/Steam"),
        home.join(".snap/data/steam/common/.local/share/Steam"),
        PathBuf::from("/usr/local/games/steam"),
        PathBuf::from("/usr/local/share/Steam"),
    ];

    let mut discovery_roots = Vec::new();
    let mut seen_roots = HashSet::new();
    let mut push_root = |path: PathBuf| {
        if path.is_dir() && seen_roots.insert(path.clone()) {
            discovery_roots.push(path);
        }
    };

    for root in steam_roots {
        if !root.is_dir() {
            continue;
        }
        push_root(root.join("steamapps/common"));
        push_root(root.join("steamapps/steamapps/common"));
        for lib in read_steam_library_paths_from_root(&root) {
            push_root(lib.join("steamapps/common"));
            push_root(lib.join("steamapps/steamapps/common"));
            push_root(lib);
        }
    }

    for extra in [
        PathBuf::from("/SteamLibrary"),
        home.join(".wine"),
        home.join(".local/share/wineprefixes"),
        home.join("Games"),
        home.join(".local/share/lutris"),
        home.join(".var/app/net.lutris.Lutris/data/lutris"),
    ] {
        push_root(extra);
    }

    let mut candidates = Vec::new();
    for root in discovery_roots {
        collect_logs_from_tree(&root, MAX_TREE_SCAN_DEPTH, &mut candidates);
    }

    candidates
        .into_iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

/// Discovers all existing Wuthering Waves `Client.log` (and fallback KRSDK
/// `debug.log`) files on this machine, prioritizing `Client.log` over
/// `debug.log` and sorting newest-first within each group.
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
        for p in query_windows_xbox_paths() {
            consider(&p, LogSource::Common);
        }
        for p in query_windows_steam_library_paths() {
            consider(&p, LogSource::Common);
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
    list.sort_by(|a, b| {
        let a_is_client = is_client_log_path(&a.path);
        let b_is_client = is_client_log_path(&b.path);
        b_is_client
            .cmp(&a_is_client)
            .then_with(|| b.mtime_ms.cmp(&a.mtime_ms))
            .then_with(|| a.path.cmp(&b.path))
    });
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
            let copy_res =
                std::fs::copy(log_path, &tmp_path).and_then(|_| std::fs::read(&tmp_path));
            let _ = std::fs::remove_file(&tmp_path);
            copy_res.map_err(|_| orig_err)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn encode_gaming_root(entries: &[&str]) -> Vec<u8> {
        let mut bytes = Vec::new();
        bytes.extend_from_slice(b"RGBX");
        bytes.extend_from_slice(&(entries.len() as u32).to_le_bytes());
        for entry in entries {
            for unit in entry.encode_utf16() {
                bytes.extend_from_slice(&unit.to_le_bytes());
            }
            bytes.extend_from_slice(&[0, 0]);
        }
        bytes
    }

    #[test]
    fn parses_xbox_gaming_root_and_rejects_unsafe_paths() {
        let raw = encode_gaming_root(&[
            r"\XboxGames",
            r"D:\CustomXbox\Library",
            r"C:\WrongDrive",
            r"\\server\share\XboxGames",
            r"\..\Escape",
            r"/XboxGames",
        ]);
        let parsed = parse_xbox_gaming_root(&raw, r"D:\");
        assert_eq!(parsed, vec![r"D:\XboxGames", r"D:\CustomXbox\Library"]);

        assert!(parse_xbox_gaming_root(b"NOPE\x01\x00\x00\x00\x00\x00", r"C:\").is_empty());
        assert!(parse_xbox_gaming_root(b"RGBX\x00\x00\x00\x00\x00\x00", r"C:\").is_empty());
    }

    #[test]
    fn parses_modern_and_legacy_steam_library_folders_vdf() {
        let vdf = r#"
"libraryfolders"
{
    "0"
    {
        "path"      "C:\\Program Files (x86)\\Steam"
        "label"     ""
        "apps"
        {
            "3513350"   "45123456789"
            "228980"    "123456"
        }
    }
    "1"
    {
        "path"      "/mnt/games/SteamLibrary"
    }
    "2"             "D:\\LegacySteamLibrary"
}
"#;
        let libs = parse_steam_library_folders_vdf(vdf);
        assert_eq!(
            libs,
            vec![
                r"C:\Program Files (x86)\Steam",
                "/mnt/games/SteamLibrary",
                r"D:\LegacySteamLibrary",
            ]
        );
    }

    #[test]
    fn collects_nested_debian_steam_and_prioritizes_client_log_over_debug_log() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let game_root = tmp
            .path()
            .join("steamapps/steamapps/common/Wuthering Waves/Wuthering Waves Game");
        let client_log = join_rel(&game_root, &CLIENT_LOG_REL);
        let debug_log = join_rel(&game_root, &GLOBAL_DEBUG_LOG_REL);

        std::fs::create_dir_all(client_log.parent().unwrap()).unwrap();
        std::fs::create_dir_all(debug_log.parent().unwrap()).unwrap();
        std::fs::write(&client_log, "client log").unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        std::fs::write(&debug_log, "newer debug log").unwrap();

        let mut found = Vec::new();
        collect_logs_from_tree(tmp.path(), MAX_TREE_SCAN_DEPTH, &mut found);
        assert!(found.contains(&client_log));
        assert!(found.contains(&debug_log));

        let saved = vec![game_root.to_string_lossy().into_owned()];
        let located = locate_client_logs(&saved);
        let client_idx = located
            .iter()
            .position(|l| Path::new(&l.path) == client_log)
            .expect("client.log located");
        let debug_idx = located
            .iter()
            .position(|l| Path::new(&l.path) == debug_log)
            .expect("debug.log located");
        assert!(
            client_idx < debug_idx,
            "Client.log should always be prioritized ahead of debug.log"
        );
    }

    #[test]
    fn resolves_xbox_content_directory_to_client_log() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let xbox_root = tmp.path().join("XboxGames");
        let client_log = join_rel(&xbox_root.join("Wuthering Waves/Content"), &CLIENT_LOG_REL);
        std::fs::create_dir_all(client_log.parent().unwrap()).unwrap();
        std::fs::write(&client_log, "xbox log").unwrap();

        let paths = normalize_game_dir_to_log_paths(&xbox_root.to_string_lossy());
        assert!(paths.contains(&client_log));
    }
}
