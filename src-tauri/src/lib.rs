mod biometric;

use std::process::Child;
use std::sync::Mutex;
use tauri::Manager;

/// The local Node server (API, database, Ollama bridge) started by the app.
struct ServerProcess(Mutex<Option<Child>>);

/// Port the bundled frontend expects (src/services/api.js → DEFAULT_SERVER_ORIGIN).
#[cfg(not(debug_assertions))]
const SERVER_PORT: &str = "4000";

/// macOS / Linux release builds: run the bundled server with the bundled Node
/// sidecar (`binaries/node-<triple>`, placed next to the app executable).
#[cfg(all(not(debug_assertions), not(windows)))]
fn spawn_server(app: &tauri::AppHandle) -> std::io::Result<Child> {
    let exe_dir = std::env::current_exe()?
        .parent()
        .map(|p| p.to_path_buf())
        .ok_or_else(|| std::io::Error::other("no executable directory"))?;
    let script = app
        .path()
        .resource_dir()
        .map_err(std::io::Error::other)?
        .join("server")
        .join("server.mjs");
    std::process::Command::new(exe_dir.join("node"))
        .arg(script)
        .env("PORT", SERVER_PORT)
        .env("HOST", "127.0.0.1")
        // Lets the server exit by itself if the app dies without cleaning up.
        .env("ATLAS_PARENT_PID", std::process::id().to_string())
        .spawn()
}

/// Windows release builds: the packaged `atlas-server.exe` next to the app.
#[cfg(all(not(debug_assertions), windows))]
fn spawn_server(_app: &tauri::AppHandle) -> std::io::Result<Child> {
    let exe = std::env::current_exe()?
        .parent()
        .map(|p| p.join("atlas-server.exe"))
        .ok_or_else(|| std::io::Error::other("no executable directory"))?;
    std::process::Command::new(exe)
        .env("PORT", SERVER_PORT)
        .env("ATLAS_PARENT_PID", std::process::id().to_string())
        .spawn()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(ServerProcess(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            biometric::biometric_status,
            biometric::biometric_enable,
            biometric::biometric_update,
            biometric::biometric_unlock,
            biometric::biometric_disable,
        ])
        .setup(|_app| {
            // In development `npm run start` (beforeDevCommand) runs the server.
            #[cfg(not(debug_assertions))]
            match spawn_server(_app.handle()) {
                Ok(child) => *_app.state::<ServerProcess>().0.lock().unwrap() = Some(child),
                Err(err) => eprintln!("Atlas: failed to start server: {err}"),
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Atlas");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(mut child) = handle.state::<ServerProcess>().0.lock().unwrap().take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    });
}
