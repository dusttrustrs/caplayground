use std::path::Path;

#[tauri::command]
fn read_tendies_file(path: String) -> Result<tauri::ipc::Response, String> {
  let file_path = Path::new(&path);
  if !file_path.exists() {
    return Err(format!("File not found: {}", path));
  }
  if !file_path.is_file() {
    return Err("Expected a .tendies, .zip, or .ca archive file (not a directory).".to_string());
  }
  let ext = file_path
    .extension()
    .and_then(|e| e.to_str())
    .map(|e| e.to_ascii_lowercase())
    .unwrap_or_default();
  if !matches!(ext.as_str(), "tendies" | "zip" | "ca") {
    return Err(format!(
      "Unsupported file type '.{}': please drop a .tendies, .zip, or .ca file.",
      ext
    ));
  }
  let bytes = std::fs::read(file_path).map_err(|e| format!("Failed to read file: {}", e))?;
  Ok(tauri::ipc::Response::new(bytes))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  tauri::Builder::default()
    .plugin(tauri_plugin_dialog::init())
    .invoke_handler(tauri::generate_handler![read_tendies_file])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
