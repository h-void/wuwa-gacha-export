use std::path::PathBuf;
use std::sync::{Arc, Mutex};

use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tokio::sync::{oneshot, watch};
use url::Url;
use wuwa_core::config::CLOUD_WUWA_URL;
use wuwa_core::i18n::backend_messages;
use wuwa_core::log_decoder::{is_valid_convene_url, parse_convene_url};
use wuwa_core::types::LocaleCode;

const CAPTURE_SENTINEL_HOST: &str = "wuwa-gacha-capture.invalid";
const CLOUD_WINDOW_LABEL: &str = "cloud-wuwa";

fn build_init_script(banner_text: &str) -> String {
    let encoded_banner = serde_json::to_string(banner_text).unwrap_or_else(|_| "\"\"".to_string());
    format!(
        r#"(function() {{
  if (window !== window.top) return;
  if (window.location.origin !== 'https://mc.kurogames.com') return;

  var dispatched = false;
  var bannerText = {encoded_banner};

  function ensureBanner() {{
    if (!document.body || document.getElementById('wuwa-gacha-cloud-banner')) return;
    var el = document.createElement('div');
    el.id = 'wuwa-gacha-cloud-banner';
    el.style.cssText = [
      'position:fixed', 'top:14px', 'left:50%', 'transform:translateX(-50%)',
      'z-index:2147483647', 'padding:10px 16px', 'border-radius:10px',
      'background:rgba(15,19,28,0.92)', 'color:#f5f4ef',
      'border:1px solid rgba(217,164,65,0.45)',
      'font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
      'box-shadow:0 8px 24px rgba(0,0,0,0.35)', 'pointer-events:none',
      'max-width:85vw', 'text-align:center'
    ].join(';');
    el.textContent = bannerText;
    document.body.appendChild(el);
  }}

  function scanIframes() {{
    if (dispatched) return;
    var frames = document.querySelectorAll('iframe[src*="aki-gm-resources"]');
    for (var i = 0; i < frames.length; i++) {{
      var src = frames[i].src || frames[i].getAttribute('src') || '';
      if (src.indexOf('/aki/gacha/index.html') !== -1) {{
        dispatched = true;
        window.location.href = 'https://{CAPTURE_SENTINEL_HOST}/?captured=' + encodeURIComponent(src);
        return;
      }}
    }}
  }}

  if (document.readyState === 'loading') {{
    document.addEventListener('DOMContentLoaded', function() {{
      ensureBanner();
      scanIframes();
    }});
  }} else {{
    ensureBanner();
    scanIframes();
  }}

  var observer = new MutationObserver(function() {{
    ensureBanner();
    scanIframes();
  }});
  if (document.documentElement) {{
    observer.observe(document.documentElement, {{ childList: true, subtree: true, attributes: true, attributeFilter: ['src'] }});
  }}
  setInterval(function() {{
    ensureBanner();
    scanIframes();
  }}, 500);
}})();"#
    )
}

type CaptureSenderSlot = Arc<Mutex<Option<oneshot::Sender<Result<String, String>>>>>;

/// Opens a dedicated native Tauri v2 WebviewWindow pointing to official Cloud Wuthering Waves (CN).
/// Zero Tauri IPC is exposed to the remote origin; capture happens cleanly via `on_navigation`.
pub async fn capture_convene_url_from_cloud(
    app: &AppHandle,
    profile_dir: PathBuf,
    locale: LocaleCode,
    cancel_rx: &mut watch::Receiver<bool>,
) -> Result<String, String> {
    if let Some(existing) = app.get_webview_window(CLOUD_WINDOW_LABEL) {
        let _ = existing.close();
    }

    let msgs = backend_messages(locale);
    let (tx, rx) = oneshot::channel::<Result<String, String>>();
    let tx_slot: CaptureSenderSlot = Arc::new(Mutex::new(Some(tx)));

    let nav_tx = Arc::clone(&tx_slot);
    let nav_app = app.clone();
    let destroy_tx = Arc::clone(&tx_slot);

    let cloud_url: Url = CLOUD_WUWA_URL.parse().map_err(|e: url::ParseError| e.to_string())?;
    let init_script = build_init_script(msgs.cloud_banner_text);

    let _ = std::fs::create_dir_all(&profile_dir);

    let window = WebviewWindowBuilder::new(app, CLOUD_WINDOW_LABEL, WebviewUrl::External(cloud_url))
        .title(msgs.cloud_window_title)
        .inner_size(1120.0, 760.0)
        .data_directory(profile_dir)
        .initialization_script(&init_script)
        .on_navigation(move |url| {
            let candidate = if url.host_str() == Some(CAPTURE_SENTINEL_HOST) {
                url.query_pairs()
                    .find(|(k, _)| k == "captured")
                    .map(|(_, v)| v.into_owned())
            } else if is_valid_convene_url(url.as_str()) {
                Some(url.as_str().to_string())
            } else {
                None
            };

            if let Some(captured) = candidate {
                if parse_convene_url(&captured, locale).is_ok() {
                    if let Ok(mut guard) = nav_tx.lock()
                        && let Some(sender) = guard.take()
                    {
                        let _ = sender.send(Ok(captured));
                    }
                    if let Some(win) = nav_app.get_webview_window(CLOUD_WINDOW_LABEL) {
                        let _ = win.close();
                    }
                }
                return false;
            }
            true
        })
        .build()
        .map_err(|e| e.to_string())?;

    let cancelled_msg = msgs.cloud_cancelled.to_string();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed)
            && let Ok(mut guard) = destroy_tx.lock()
            && let Some(sender) = guard.take()
        {
            let _ = sender.send(Err(cancelled_msg.clone()));
        }
    });

    tokio::select! {
        res = rx => res.unwrap_or_else(|_| Err(msgs.cloud_cancelled.to_string())),
        _ = wait_until_cancelled(cancel_rx) => {
            if let Some(win) = app.get_webview_window(CLOUD_WINDOW_LABEL) {
                let _ = win.close();
            }
            Err(msgs.fetch_aborted.to_string())
        }
    }
}

async fn wait_until_cancelled(cancel_rx: &mut watch::Receiver<bool>) {
    while !*cancel_rx.borrow() {
        if cancel_rx.changed().await.is_err() {
            std::future::pending::<()>().await;
        }
    }
}
