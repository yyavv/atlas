#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // In production we spawn the packaged server sidecar so the app can talk to
    // the local Express API without requiring a separate Node install.
    #[cfg(not(debug_assertions))]
{
    builder = builder.setup(|_app| {
        if let Ok(mut exe_path) = std::env::current_exe() {
            exe_path.pop();
            // exe_path.push("atlas-server-x86_64-pc-windows-msvc.exe");
            exe_path.push("atlas-server.exe");

            println!("Trying to start: {:?}", exe_path);
            
let result = std::process::Command::new("node")
            .args(["server/src/index.js"])
            .spawn();

        match result {
            Ok(_) => println!("Server started"),
            Err(e) => println!("Server failed: {:?}", e),
        }

            match std::process::Command::new(&exe_path).spawn() {
                Ok(_) => println!("Server started"),
                Err(e) => println!("Server failed: {:?}", e),
            }
        }

        Ok(())
    });
}

    builder
        .run(tauri::generate_context!())
        .expect("error while running Atlas");
}
