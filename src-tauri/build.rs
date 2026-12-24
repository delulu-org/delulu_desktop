use std::fs;
use std::path::PathBuf;

fn main() {
    let manifest_dir = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap_or_default());
    let env_local = manifest_dir.join("../.env.local");
    if env_local.is_file() {
        println!("cargo:rerun-if-changed={}", env_local.display());
        if let Ok(content) = fs::read_to_string(&env_local) {
            for line in content.lines() {
                let trimmed = line.trim();
                if trimmed.is_empty() || trimmed.starts_with('#') {
                    continue;
                }
                if let Some((k, v)) = trimmed.split_once('=') {
                    let key = k.trim();
                    if key == "VITE_SENTRY_DSN" || key == "DELULU_SENTRY_DSN" {
                        let val = v.trim().trim_matches('"').trim_matches('\'');
                        if !val.is_empty() {
                            println!("cargo:rustc-env=DELULU_SENTRY_DSN={val}");
                        }
                    }
                }
            }
        }
    }
    tauri_build::build()
}
