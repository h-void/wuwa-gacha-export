use std::collections::HashMap;
use std::sync::OnceLock;

use regex::Regex;
use url::Url;

use crate::i18n::{backend_messages, msg_missing_url_params};
use crate::types::{ConveneCredential, LocaleCode, ServerRegion};

const GACHA_PATH: &str = "/aki/gacha/index.html";

fn open_webview_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r#"OpenWebView.*?sdkJson.*?"url":"([^"]+)""#).unwrap())
}

fn log_timestamp_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"\[(\d{4}\.\d{2}\.\d{2}-\d{2}\.\d{2}\.\d{2}:\d{3})\]").unwrap())
}

fn fallback_url_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| {
        Regex::new(
            r#"https://aki-gm-resources(?:-oversea)?\.aki-game\.(?:com|net)/aki/gacha/index\.html#/record[^\s"'<>]*"#,
        )
        .unwrap()
    })
}

fn loose_url_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r#"https?://[^\s"'<>]+"#).unwrap())
}

/// Decodes Wuthering Waves v3.4+ XOR-obfuscated `Client.log` bytes.
/// Key selection depends on the parity of each encoded byte (odd -> 0xA5, even -> 0xEF).
/// Note: This transformation is NOT self-inverse.
pub fn decode_client_log_xor(raw: &[u8]) -> String {
    let start = if raw.len() >= 3 && raw[0] == 0xEF && raw[1] == 0xBB && raw[2] == 0xBF {
        3
    } else {
        0
    };
    let decoded: Vec<u8> = raw[start..]
        .iter()
        .map(|&b| b ^ if (b & 1) != 0 { 0xA5 } else { 0xEF })
        .collect();
    String::from_utf8_lossy(&decoded).into_owned()
}

/// Encodes plain UTF-8 text into v3.4+ Client.log XOR format (for unit tests).
pub fn encode_client_log_xor_for_test(plain: &str, include_bom: bool) -> Vec<u8> {
    let bytes = plain.as_bytes();
    let mut out = Vec::with_capacity(bytes.len() + if include_bom { 3 } else { 0 });
    if include_bom {
        out.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
    }
    for &p in bytes {
        out.push(p ^ if (p & 1) != 0 { 0xEF } else { 0xA5 });
    }
    out
}

fn normalize_logged_url(raw_url: &str) -> String {
    let replaced = raw_url
        .replace("\\u0026", "&")
        .replace("\\U0026", "&");
    let trimmed = replaced.trim();
    let ascii_prefix = match trimmed.bytes().position(|b| b > 0x7F) {
        Some(idx) => &trimmed[..idx],
        None => trimmed,
    };
    ascii_prefix
        .trim_end_matches(['.', ',', ';', ':', '!', '?', ')', ']', '}'])
        .to_string()
}

pub fn is_valid_convene_host(host: &str) -> bool {
    matches!(
        host,
        "aki-gm-resources.aki-game.com"
            | "aki-gm-resources-oversea.aki-game.net"
            | "aki-gm-resources.aki-game.net"
    )
}

pub fn is_valid_convene_url(raw_url: &str) -> bool {
    let Ok(parsed) = Url::parse(raw_url) else {
        return false;
    };
    let hash = parsed.fragment().unwrap_or("");
    parsed.scheme() == "https"
        && parsed.host_str().is_some_and(is_valid_convene_host)
        && parsed.path() == GACHA_PATH
        && (hash == "/record" || hash.starts_with("/record?"))
}

/// Extracts the newest valid convene record URL from decoded log text.
/// Prefers `OpenWebView ... sdkJson` lines ordered by log timestamp, then falls
/// back to scanning all matching URLs from newest to oldest.
pub fn extract_convene_url_from_text(text: &str) -> Option<String> {
    let mut latest_url: Option<String> = None;
    let mut latest_time: Option<String> = None;

    for line in text.lines() {
        if !line.contains("OpenWebView") || !line.contains("sdkJson") {
            continue;
        }
        let Some(caps) = open_webview_re().captures(line) else {
            continue;
        };
        let Some(raw_match) = caps.get(1) else {
            continue;
        };
        let candidate = normalize_logged_url(raw_match.as_str());
        if !is_valid_convene_url(&candidate) {
            continue;
        }

        let ts = log_timestamp_re()
            .captures(line)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string());

        let is_newer = match (&latest_url, &ts, &latest_time) {
            (None, _, _) => true,
            (Some(_), Some(curr), None) => {
                let _ = curr;
                true
            }
            (Some(_), Some(curr), Some(prev)) => curr >= prev,
            _ => false,
        };

        if is_newer {
            latest_url = Some(candidate);
            if let Some(t) = ts {
                latest_time = Some(t);
            }
        }
    }

    if let Some(url) = latest_url
        && parse_convene_url(&url, LocaleCode::EnUs).is_ok()
    {
        return Some(url);
    }

    let matches: Vec<&str> = fallback_url_re()
        .find_iter(text)
        .map(|m| m.as_str())
        .collect();
    for raw in matches.into_iter().rev() {
        let candidate = normalize_logged_url(raw);
        if is_valid_convene_url(&candidate)
            && parse_convene_url(&candidate, LocaleCode::EnUs).is_ok()
        {
            return Some(candidate);
        }
    }

    None
}

/// Extracts the latest convene URL from raw `Client.log` bytes.
/// Dual-mode: tries plaintext UTF-8 first, then decodes using v3.4+ XOR algorithm.
pub fn extract_convene_url_from_log_buffer(raw: &[u8]) -> Option<String> {
    if raw.is_empty() {
        return None;
    }

    let plain_text = String::from_utf8_lossy(raw);
    if let Some(url) = extract_convene_url_from_text(&plain_text) {
        return Some(url);
    }

    let decoded_text = decode_client_log_xor(raw);
    extract_convene_url_from_text(&decoded_text)
}

pub fn detect_server_region(host: &str, player_id: &str, svr_area: Option<&str>) -> ServerRegion {
    if let Some(area) = svr_area {
        if area.eq_ignore_ascii_case("cn") {
            return ServerRegion::Cn;
        }
        if area.eq_ignore_ascii_case("global") {
            return ServerRegion::Global;
        }
    }
    if host.ends_with(".aki-game.com") || host.ends_with(".aki-game2.com") {
        return ServerRegion::Cn;
    }
    if host.ends_with(".aki-game.net") || host.ends_with(".aki-game2.net") {
        return ServerRegion::Global;
    }
    if player_id.starts_with('1') {
        ServerRegion::Cn
    } else {
        ServerRegion::Global
    }
}

/// Parses a Wuthering Waves convene history URL (or arbitrary text containing one)
/// into structured API request credentials.
/// Reads query params from both main URL query and `#/record?...` hash fragment,
/// with hash parameters taking precedence (required for Cloud WuWa URLs).
pub fn parse_convene_url(raw_input: &str, locale: LocaleCode) -> Result<ConveneCredential, String> {
    let trimmed = raw_input.trim();
    let target_url = if is_valid_convene_url(trimmed) {
        trimmed.to_string()
    } else if let Some(extracted) = extract_convene_url_from_text(trimmed) {
        extracted
    } else if let Some(loose) = loose_url_re().find(trimmed) {
        normalize_logged_url(loose.as_str())
    } else {
        trimmed.to_string()
    };

    let parsed = Url::parse(&target_url)
        .map_err(|_| backend_messages(locale).invalid_convene_url.to_string())?;

    let mut params: HashMap<String, String> = HashMap::new();
    for (k, v) in parsed.query_pairs() {
        params.insert(k.into_owned(), v.into_owned());
    }

    if let Some(fragment) = parsed.fragment()
        && let Some(idx) = fragment.find('?')
    {
        let hash_query = &fragment[idx + 1..];
        for (k, v) in url::form_urlencoded::parse(hash_query.as_bytes()) {
            params.insert(k.into_owned(), v.into_owned());
        }
    }

    let player_id = params
        .get("player_id")
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    let server_id = params
        .get("svr_id")
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    let record_id = params
        .get("record_id")
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    let card_pool_id = params
        .get("resources_id")
        .or_else(|| params.get("gacha_id"))
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    let language_code = params
        .get("lang")
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "zh-Hans".to_string());
    let svr_area = params.get("svr_area").map(String::as_str);

    let mut missing = Vec::new();
    if player_id.is_empty() {
        missing.push("player_id");
    }
    if server_id.is_empty() {
        missing.push("svr_id");
    }
    if record_id.is_empty() {
        missing.push("record_id");
    }
    if card_pool_id.is_empty() {
        missing.push("resources_id");
    }
    if !missing.is_empty() {
        return Err(msg_missing_url_params(locale, &missing.join(", ")));
    }

    let host = parsed.host_str().unwrap_or("");
    let server_region = detect_server_region(host, &player_id, svr_area);

    Ok(ConveneCredential {
        player_id,
        server_id,
        record_id,
        card_pool_id,
        language_code,
        server_region,
        raw_url: target_url,
    })
}
