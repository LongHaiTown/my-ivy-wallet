use serde::Serialize;
use std::io::{Cursor, Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

struct CloseToTrayState(AtomicBool);

#[derive(Serialize)]
struct AppInfo {
    version: String,
    os: &'static str,
    arch: &'static str,
}

#[tauri::command]
fn get_app_info(app: tauri::AppHandle) -> AppInfo {
    AppInfo {
        version: app.package_info().version.to_string(),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

#[tauri::command]
fn set_close_to_tray(state: tauri::State<CloseToTrayState>, enabled: bool) {
    state.0.store(enabled, Ordering::Relaxed);
}

#[tauri::command]
fn save_text_file(path: String, content: String, utf8_bom: bool) -> Result<(), String> {
    let mut bytes = Vec::with_capacity(content.len() + if utf8_bom { 3 } else { 0 });
    if utf8_bom {
        bytes.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
    }
    bytes.extend_from_slice(content.as_bytes());
    std::fs::write(&path, bytes).map_err(|e| format!("Không thể ghi file: {e}"))
}

fn decode_utf16_be(bytes: &[u8]) -> Result<String, String> {
    if bytes.len() % 2 != 0 {
        return Err("Dữ liệu UTF-16 BE có độ dài lẻ không hợp lệ.".to_string());
    }
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|chunk| u16::from_be_bytes([chunk[0], chunk[1]]))
        .collect();
    String::from_utf16(&units).map_err(|e| format!("Lỗi giải mã UTF-16 BE: {e}"))
}

fn decode_utf16_le(bytes: &[u8]) -> Result<String, String> {
    if bytes.len() % 2 != 0 {
        return Err("Dữ liệu UTF-16 LE có độ dài lẻ không hợp lệ.".to_string());
    }
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|chunk| u16::from_le_bytes([chunk[0], chunk[1]]))
        .collect();
    String::from_utf16(&units).map_err(|e| format!("Lỗi giải mã UTF-16 LE: {e}"))
}

fn decode_text_bytes(bytes: &[u8]) -> Result<String, String> {
    if bytes.starts_with(&[0xFE, 0xFF]) {
        return decode_utf16_be(&bytes[2..]);
    }
    if bytes.starts_with(&[0xFF, 0xFE]) {
        return decode_utf16_le(&bytes[2..]);
    }
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        return String::from_utf8(bytes[3..].to_vec())
            .map_err(|e| format!("Lỗi giải mã UTF-8 (BOM): {e}"));
    }

    // Heuristic for UTF-16 without BOM
    if bytes.len() >= 4 && bytes.len() % 2 == 0 {
        if bytes[0] == 0x00 && bytes[1] != 0x00 && bytes[2] == 0x00 {
            if let Ok(text) = decode_utf16_be(bytes) {
                return Ok(text);
            }
        }
        if bytes[0] != 0x00 && bytes[1] == 0x00 && bytes[3] == 0x00 {
            if let Ok(text) = decode_utf16_le(bytes) {
                return Ok(text);
            }
        }
    }

    String::from_utf8(bytes.to_vec()).map_err(|e| format!("Lỗi giải mã UTF-8: {e}"))
}

#[tauri::command]
fn read_import_file(path: String) -> Result<String, String> {
    let bytes = std::fs::read(&path).map_err(|e| format!("Không thể đọc file: {e}"))?;
    let is_zip = path.to_ascii_lowercase().ends_with(".zip")
        || bytes.starts_with(&[0x50, 0x4B, 0x03, 0x04]);

    if is_zip {
        let mut archive = ZipArchive::new(Cursor::new(bytes))
            .map_err(|e| format!("Không thể mở file ZIP: {e}"))?;
        for i in 0..archive.len() {
            let mut entry = archive
                .by_index(i)
                .map_err(|e| format!("Lỗi đọc entry trong ZIP: {e}"))?;
            if entry.is_dir() {
                continue;
            }
            if entry.name().to_ascii_lowercase().ends_with(".json") {
                let mut entry_bytes = Vec::new();
                entry
                    .read_to_end(&mut entry_bytes)
                    .map_err(|e| format!("Lỗi giải nén JSON trong ZIP: {e}"))?;
                return decode_text_bytes(&entry_bytes);
            }
        }
        return Err("Không tìm thấy file .json hợp lệ bên trong file ZIP.".to_string());
    }

    decode_text_bytes(&bytes)
}

#[tauri::command]
fn save_android_backup_zip(path: String, json_content: String) -> Result<(), String> {
    let mut utf16_bytes = Vec::with_capacity(2 + json_content.len() * 2);
    // Match Android Java Charsets.UTF_16 (UTF-16 Big-Endian with BOM)
    utf16_bytes.extend_from_slice(&[0xFE, 0xFF]);
    for unit in json_content.encode_utf16() {
        utf16_bytes.extend_from_slice(&unit.to_be_bytes());
    }

    let file = std::fs::File::create(&path)
        .map_err(|e| format!("Không thể tạo file ZIP: {e}"))?;
    let mut writer = ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    writer
        .start_file("data.json", options)
        .map_err(|e| format!("Không thể khởi tạo entry data.json trong ZIP: {e}"))?;
    writer
        .write_all(&utf16_bytes)
        .map_err(|e| format!("Không thể ghi nội dung vào ZIP: {e}"))?;
    writer
        .finish()
        .map_err(|e| format!("Không thể hoàn tất file ZIP: {e}"))?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(CloseToTrayState(AtomicBool::new(true)))
        .setup(|app| {
            let show_item = MenuItem::with_id(app, "show", "Mở My Ivy Wallet", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("My Ivy Wallet")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let close_to_tray = window
                    .state::<CloseToTrayState>()
                    .0
                    .load(Ordering::Relaxed);
                if close_to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            save_text_file,
            set_close_to_tray,
            read_import_file,
            save_android_backup_zip
        ])
        .run(tauri::generate_context!())
        .expect("error while running My Ivy Wallet desktop application");
}
