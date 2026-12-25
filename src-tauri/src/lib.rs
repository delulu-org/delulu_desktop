use tauri::Manager;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

fn is_transient_network_noise(msg: &str) -> bool {
    let lower = msg.to_ascii_lowercase();
    [
        "host is unreachable",
        "network is unreachable",
        "connection refused",
        "connection reset",
        "timed out",
        "broken pipe",
        "dns error",
        "os error 10051",
        "os error 10060",
        "os error 10061",
        "os error 10065",
    ]
    .iter()
    .any(|needle| lower.contains(needle))
}

fn scrub_pii(input: &str) -> String {
    let mut out = input.to_string();
    if let Some(idx) = out.find("Bearer ") {
        let end = out[idx + 7..]
            .find(char::is_whitespace)
            .map(|o| idx + 7 + o)
            .unwrap_or(out.len());
        out.replace_range(idx..end, "Bearer [REDACTED]");
    }
    if let Ok(user) = std::env::var("USERNAME").or_else(|_| std::env::var("USER")) {
        if !user.is_empty() {
            out = out.replace(&user, "<USER>");
        }
    }
    out
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let sentry_dsn = option_env!("DELULU_SENTRY_DSN")
        .filter(|s| !s.trim().is_empty())
        .map(str::to_string)
        .or_else(|| {
            std::env::var("DELULU_SENTRY_DSN")
                .ok()
                .filter(|s| !s.trim().is_empty())
        });

    let _sentry_guard = sentry_dsn.map(|dsn| {
        sentry::init((
            dsn,
            sentry::ClientOptions {
                release: Some(concat!("delulu@", env!("CARGO_PKG_VERSION")).into()),
                environment: Some(if cfg!(debug_assertions) { "development" } else { "production" }.into()),
                send_default_pii: false,
                traces_sample_rate: if cfg!(debug_assertions) { 1.0 } else { 0.1 },
                before_send: Some(std::sync::Arc::new(|mut event| {
                    if event.message.as_deref().is_some_and(is_transient_network_noise)
                        || event
                            .exception
                            .values
                            .iter()
                            .filter_map(|ex| ex.value.as_deref())
                            .any(is_transient_network_noise)
                    {
                        return None;
                    }
                    event.user = None;
                    event.request = None;
                    if let Some(ref mut msg) = event.message {
                        *msg = scrub_pii(msg);
                    }
                    for ex in &mut event.exception.values {
                        if let Some(ref mut val) = ex.value {
                            *val = scrub_pii(val);
                        }
                    }
                    Some(event)
                })),
                ..Default::default()
            },
        ))
    });

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "delulu_core=debug,tower_http=debug,axum=trace".into()),
        )
        .with(tracing_subscriber::fmt::layer().with_writer(std::io::stderr))
        .with(sentry::integrations::tracing::layer().event_filter(|md| {
            let target = md.target();
            if target.starts_with("librqbit")
                || target.starts_with("tower_http")
                || target.starts_with("hyper")
                || target.starts_with("reqwest")
                || target.starts_with("axum")
            {
                return sentry::integrations::tracing::EventFilter::Ignore;
            }
            // Only capture ERRORs; drop INFO/WARN/DEBUG breadcrumbs so media titles never leak.
            if *md.level() == tracing::Level::ERROR {
                sentry::integrations::tracing::EventFilter::Event
            } else {
                sentry::integrations::tracing::EventFilter::Ignore
            }
        }))
        .init();

    tauri::Builder::default()
        // Single-instance guard: Surfaces existing window and forwards any deep links on duplicate launch
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }

            for arg in &argv {
                let trimmed = arg.trim().trim_matches('"').trim_matches('\'');
                if trimmed.starts_with("delulu://") || trimmed.starts_with("delulu:") {
                    eprintln!("[single_instance] Intercepted deep link URL: {}", trimmed);
                    delulu_shell_lib::deeplink::handle_incoming_url(app, trimmed);
                }
            }
        }))
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(delulu_shell_lib::init())
        // Registered handlers including catalog & addons lifecycle
        .invoke_handler(delulu_shell_lib::invoke_handler())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                #[cfg(target_os = "windows")]
                {
                    // shadow=false keeps the client area frame-free in fullscreen (no flash / 1px viewport mismatch)
                    if let Ok(hwnd) = window.hwnd() {
                        let player_engine = app.state::<std::sync::Arc<dyn delulu_shell_lib::player::PlayerEngine>>();
                        if let Err(e) = player_engine.init_window(hwnd.0 as isize) {
                            eprintln!("[delulu_desktop] Failed to attach MPV to HWND: {}", e);
                        } else {
                            eprintln!("[delulu_desktop] MPV successfully attached to main window HWND: 0x{:X}", hwnd.0 as usize);
                        }
                    }
                }
                #[cfg(debug_assertions)]
                {
                    window.open_devtools();
                }
            }

            // Register delulu:// deep-link scheme and runtime URL handler on desktop
            #[cfg(any(target_os = "windows", target_os = "macos", target_os = "linux"))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                let deep_link = app.deep_link();
                if let Err(e) = deep_link.register(delulu_shell_lib::deeplink::DELULU_SCHEME) {
                    eprintln!("[delulu_desktop] Deep-link scheme registration warning: {}", e);
                } else {
                    eprintln!("[delulu_desktop] Registered deep-link scheme: {}", delulu_shell_lib::deeplink::DELULU_SCHEME);
                }

                let handle = app.handle().clone();
                deep_link.on_open_url(move |event| {
                    for url in event.urls() {
                        delulu_shell_lib::deeplink::handle_incoming_url(&handle, url.as_str());
                    }
                });
            }

            // Check if application was cold-launched with a deep link argument
            for arg in std::env::args() {
                let trimmed = arg.trim().trim_matches('"').trim_matches('\'');
                if trimmed.starts_with("delulu://") || trimmed.starts_with("delulu:") {
                    eprintln!("[cold_launch] Intercepted deep link URL: {}", trimmed);
                    let handle = app.handle().clone();
                    let url = trimmed.to_string();
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_millis(800));
                        delulu_shell_lib::deeplink::handle_incoming_url(&handle, &url);
                    });
                }
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
