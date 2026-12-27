use serde::Serialize;
use std::io::{Cursor, Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, LogicalSize, Manager, Monitor, PhysicalPosition, Size, WebviewWindow, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const DEFAULT_WIDGET_WIDTH: f64 = 352.0;
const DEFAULT_WIDGET_HEIGHT: f64 = 68.0;
const WIDGET_SCREEN_MARGIN_LOGICAL: f64 = 16.0;

struct CloseToTrayState(AtomicBool);

struct WidgetRuntimeState {
    is_ready: AtomicBool,
    is_expanded: AtomicBool,
    is_programmatic_move: AtomicBool,
    saved_dock_pos: Mutex<Option<(i32, i32)>>,
}

impl Default for WidgetRuntimeState {
    fn default() -> Self {
        Self {
            is_ready: AtomicBool::new(false),
            is_expanded: AtomicBool::new(false),
            is_programmatic_move: AtomicBool::new(false),
            saved_dock_pos: Mutex::new(None),
        }
    }
}

#[derive(Serialize)]
struct AppInfo {
    version: String,
    os: &'static str,
    arch: &'static str,
}

#[derive(Clone, Serialize)]
struct WidgetPositionPayload {
    x: i32,
    y: i32,
}

fn find_monitor_for_point(app: &tauri::AppHandle, x: i32, y: i32) -> Option<Monitor> {
    if let Ok(monitors) = app.available_monitors() {
        for monitor in &monitors {
            let wa = monitor.work_area();
            let left = wa.position.x;
            let top = wa.position.y;
            let right = left + wa.size.width as i32;
            let bottom = top + wa.size.height as i32;
            if x >= left && x < right && y >= top && y < bottom {
                return Some(monitor.clone());
            }
        }
    }
    app.primary_monitor().ok().flatten()
}

fn clamp_to_monitor(
    monitor: &Monitor,
    x: i32,
    y: i32,
    logical_w: f64,
    logical_h: f64,
) -> (i32, i32) {
    let scale = monitor.scale_factor();
    let wa = monitor.work_area();
    let pw = (logical_w * scale).round() as i32;
    let ph = (logical_h * scale).round() as i32;

    let min_x = wa.position.x;
    let min_y = wa.position.y;
    let max_x = (wa.position.x + wa.size.width as i32 - pw).max(min_x);
    let max_y = (wa.position.y + wa.size.height as i32 - ph).max(min_y);

    (x.clamp(min_x, max_x), y.clamp(min_y, max_y))
}

fn default_dock_position(
    app: &tauri::AppHandle,
    logical_w: f64,
    logical_h: f64,
) -> Option<(i32, i32)> {
    let monitor = app.primary_monitor().ok().flatten()?;
    let scale = monitor.scale_factor();
    let wa = monitor.work_area();
    let pw = (logical_w * scale).round() as i32;
    let ph = (logical_h * scale).round() as i32;
    let margin = (WIDGET_SCREEN_MARGIN_LOGICAL * scale).round() as i32;

    let x = wa.position.x + wa.size.width as i32 - pw - margin;
    let y = wa.position.y + wa.size.height as i32 - ph - margin;
    Some(clamp_to_monitor(&monitor, x, y, logical_w, logical_h))
}

fn set_widget_pos_programmatic(
    widget: &WebviewWindow,
    state: &WidgetRuntimeState,
    x: i32,
    y: i32,
) {
    state.is_programmatic_move.store(true, Ordering::SeqCst);
    let _ = widget.set_position(PhysicalPosition::new(x, y));
    state.is_programmatic_move.store(false, Ordering::SeqCst);
}

fn focus_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn show_widget_internal(
    app: &tauri::AppHandle,
    state: &WidgetRuntimeState,
    saved_x: Option<i32>,
    saved_y: Option<i32>,
    always_on_top: Option<bool>,
    focus: bool,
    emit_summon: bool,
) {
    if !state.is_ready.load(Ordering::Relaxed) {
        if focus || emit_summon {
            focus_main_window(app);
        }
        return;
    }

    let Some(widget) = app.get_webview_window("widget") else {
        return;
    };

    if let Some(aot) = always_on_top {
        let _ = widget.set_always_on_top(aot);
    }

    let target_pos = match (saved_x, saved_y) {
        (Some(x), Some(y)) => {
            if let Some(monitor) = find_monitor_for_point(app, x, y) {
                Some(clamp_to_monitor(
                    &monitor,
                    x,
                    y,
                    DEFAULT_WIDGET_WIDTH,
                    DEFAULT_WIDGET_HEIGHT,
                ))
            } else {
                default_dock_position(app, DEFAULT_WIDGET_WIDTH, DEFAULT_WIDGET_HEIGHT)
            }
        }
        _ => {
            let cached = state.saved_dock_pos.lock().ok().and_then(|guard| *guard);
            match cached {
                Some((x, y)) => find_monitor_for_point(app, x, y)
                    .map(|m| clamp_to_monitor(&m, x, y, DEFAULT_WIDGET_WIDTH, DEFAULT_WIDGET_HEIGHT))
                    .or_else(|| {
                        default_dock_position(app, DEFAULT_WIDGET_WIDTH, DEFAULT_WIDGET_HEIGHT)
                    }),
                None => default_dock_position(app, DEFAULT_WIDGET_WIDTH, DEFAULT_WIDGET_HEIGHT),
            }
        }
    };

    if let Some((cx, cy)) = target_pos {
        if !state.is_expanded.load(Ordering::Relaxed) {
            set_widget_pos_programmatic(&widget, state, cx, cy);
            if let Ok(mut guard) = state.saved_dock_pos.lock() {
                *guard = Some((cx, cy));
            }
        }
    }

    let _ = widget.unminimize();
    let _ = widget.show();
    if focus {
        let _ = widget.set_focus();
    }
    let _ = app.emit("ivy:widget-visibility", true);
    if emit_summon {
        let _ = app.emit_to("widget", "ivy:widget-summon", ());
    }
}

fn hide_widget_internal(app: &tauri::AppHandle, state: &WidgetRuntimeState) {
    if let Some(widget) = app.get_webview_window("widget") {
        let _ = widget.hide();
        state.is_expanded.store(false, Ordering::Relaxed);
    }
    let _ = app.emit("ivy:widget-visibility", false);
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
fn set_widget_ready(
    app: tauri::AppHandle,
    state: tauri::State<WidgetRuntimeState>,
    ready: bool,
) {
    state.is_ready.store(ready, Ordering::Relaxed);
    if !ready {
        hide_widget_internal(&app, &state);
    }
}

#[tauri::command]
fn show_widget_window(
    app: tauri::AppHandle,
    state: tauri::State<WidgetRuntimeState>,
    x: Option<i32>,
    y: Option<i32>,
    always_on_top: Option<bool>,
    focus: Option<bool>,
) {
    show_widget_internal(
        &app,
        &state,
        x,
        y,
        always_on_top,
        focus.unwrap_or(false),
        false,
    );
}

#[tauri::command]
fn hide_widget_window(app: tauri::AppHandle, state: tauri::State<WidgetRuntimeState>) {
    hide_widget_internal(&app, &state);
}

#[tauri::command]
fn toggle_widget_window(app: tauri::AppHandle, state: tauri::State<WidgetRuntimeState>) {
    if !state.is_ready.load(Ordering::Relaxed) {
        focus_main_window(&app);
        return;
    }
    if let Some(widget) = app.get_webview_window("widget") {
        if widget.is_visible().unwrap_or(false) {
            hide_widget_internal(&app, &state);
        } else {
            show_widget_internal(&app, &state, None, None, None, true, false);
        }
    }
}

#[tauri::command]
fn set_widget_always_on_top(app: tauri::AppHandle, enabled: bool) {
    if let Some(widget) = app.get_webview_window("widget") {
        let _ = widget.set_always_on_top(enabled);
    }
}

#[tauri::command]
fn resize_widget_window(
    app: tauri::AppHandle,
    state: tauri::State<WidgetRuntimeState>,
    width: f64,
    height: f64,
    expanded: bool,
) {
    let Some(widget) = app.get_webview_window("widget") else {
        return;
    };

    let clamped_w = width.clamp(300.0, 520.0);
    let clamped_h = height.clamp(DEFAULT_WIDGET_HEIGHT, 560.0);
    let was_expanded = state.is_expanded.swap(expanded, Ordering::SeqCst);

    if expanded && !was_expanded {
        if let Ok(pos) = widget.outer_position() {
            if let Ok(mut guard) = state.saved_dock_pos.lock() {
                *guard = Some((pos.x, pos.y));
            }
        }
    }

    let anchor_pos = if expanded {
        state
            .saved_dock_pos
            .lock()
            .ok()
            .and_then(|g| *g)
            .or_else(|| widget.outer_position().ok().map(|p| (p.x, p.y)))
    } else {
        state
            .saved_dock_pos
            .lock()
            .ok()
            .and_then(|g| *g)
            .or_else(|| widget.outer_position().ok().map(|p| (p.x, p.y)))
    };

    let target_pos = anchor_pos.and_then(|(ax, ay)| {
        let monitor = find_monitor_for_point(&app, ax, ay)?;
        let scale = monitor.scale_factor();
        let wa = monitor.work_area();
        let new_ph = (clamped_h * scale).round() as i32;
        let wa_bottom = wa.position.y + wa.size.height as i32;

        // If expanding near bottom edge, shift upward so dock stays anchored near cursor
        let desired_y = if expanded && ay + new_ph > wa_bottom {
            let dock_ph = (DEFAULT_WIDGET_HEIGHT * scale).round() as i32;
            (ay + dock_ph - new_ph).max(wa.position.y)
        } else {
            ay
        };

        Some(clamp_to_monitor(&monitor, ax, desired_y, clamped_w, clamped_h))
    });

    if expanded {
        if let Some((tx, ty)) = target_pos {
            set_widget_pos_programmatic(&widget, &state, tx, ty);
        }
        let _ = widget.set_size(Size::Logical(LogicalSize::new(clamped_w, clamped_h)));
    } else {
        let _ = widget.set_size(Size::Logical(LogicalSize::new(clamped_w, clamped_h)));
        if let Some((tx, ty)) = target_pos {
            set_widget_pos_programmatic(&widget, &state, tx, ty);
        }
    }
}

#[tauri::command]
fn reset_widget_position(
    app: tauri::AppHandle,
    state: tauri::State<WidgetRuntimeState>,
) -> Result<WidgetPositionPayload, String> {
    let Some(widget) = app.get_webview_window("widget") else {
        return Err("Widget window not found.".to_string());
    };
    let (x, y) = default_dock_position(&app, DEFAULT_WIDGET_WIDTH, DEFAULT_WIDGET_HEIGHT)
        .ok_or_else(|| "Unable to determine primary monitor bounds.".to_string())?;
    state.is_expanded.store(false, Ordering::SeqCst);
    let _ = widget.set_size(Size::Logical(LogicalSize::new(
        DEFAULT_WIDGET_WIDTH,
        DEFAULT_WIDGET_HEIGHT,
    )));
    set_widget_pos_programmatic(&widget, &state, x, y);
    if let Ok(mut guard) = state.saved_dock_pos.lock() {
        *guard = Some((x, y));
    }
    Ok(WidgetPositionPayload { x, y })
}

#[tauri::command]
fn open_main_with_draft(app: tauri::AppHandle, draft_json: String) {
    focus_main_window(&app);
    let _ = app.emit_to("main", "ivy:open-tx-editor", draft_json);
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
    let summon_shortcut = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::KeyI);

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, shortcut, event| {
                    if shortcut == &summon_shortcut && event.state() == ShortcutState::Pressed {
                        let state = app.state::<WidgetRuntimeState>();
                        if !state.is_ready.load(Ordering::Relaxed) {
                            focus_main_window(app);
                            return;
                        }
                        if let Some(widget) = app.get_webview_window("widget") {
                            let visible = widget.is_visible().unwrap_or(false);
                            let focused = widget.is_focused().unwrap_or(false);
                            if visible && focused {
                                hide_widget_internal(app, &state);
                            } else {
                                show_widget_internal(app, &state, None, None, None, true, true);
                            }
                        }
                    }
                })
                .build(),
        )
        .manage(CloseToTrayState(AtomicBool::new(true)))
        .manage(WidgetRuntimeState::default())
        .setup(move |app| {
            // Register Ctrl+Shift+I gracefully (do not panic if another app owns it)
            if let Err(err) = app.global_shortcut().register(summon_shortcut) {
                eprintln!("[ivy-widget] Unable to register Ctrl+Shift+I global shortcut: {err}");
            }

            let show_item =
                MenuItem::with_id(app, "show", "Mở My Ivy Wallet", true, None::<&str>)?;
            let toggle_widget_item = MenuItem::with_id(
                app,
                "toggle_widget",
                "Hiện/Ẩn Mini-Widget (Ctrl+Shift+I)",
                true,
                None::<&str>,
            )?;
            let quit_item = MenuItem::with_id(app, "quit", "Thoát", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &toggle_widget_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("My Ivy Wallet")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        focus_main_window(app);
                    }
                    "toggle_widget" => {
                        let state = app.state::<WidgetRuntimeState>();
                        if !state.is_ready.load(Ordering::Relaxed) {
                            focus_main_window(app);
                            return;
                        }
                        if let Some(widget) = app.get_webview_window("widget") {
                            if widget.is_visible().unwrap_or(false) {
                                hide_widget_internal(app, &state);
                            } else {
                                show_widget_internal(app, &state, None, None, None, true, false);
                            }
                        }
                    }
                    "quit" => {
                        let _ = app.global_shortcut().unregister_all();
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
                        focus_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                if window.label() == "widget" {
                    api.prevent_close();
                    let state = window.state::<WidgetRuntimeState>();
                    hide_widget_internal(window.app_handle(), &state);
                    return;
                }

                let close_to_tray = window
                    .state::<CloseToTrayState>()
                    .0
                    .load(Ordering::Relaxed);
                if close_to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    let _ = window.app_handle().global_shortcut().unregister_all();
                    window.app_handle().exit(0);
                }
            }
            WindowEvent::Moved(pos) => {
                if window.label() == "widget" {
                    let state = window.state::<WidgetRuntimeState>();
                    if !state.is_expanded.load(Ordering::Relaxed)
                        && !state.is_programmatic_move.load(Ordering::SeqCst)
                    {
                        if let Ok(mut guard) = state.saved_dock_pos.lock() {
                            *guard = Some((pos.x, pos.y));
                        }
                        let _ = window.app_handle().emit_to(
                            "widget",
                            "ivy:widget-moved",
                            WidgetPositionPayload { x: pos.x, y: pos.y },
                        );
                    }
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            get_app_info,
            save_text_file,
            set_close_to_tray,
            set_widget_ready,
            show_widget_window,
            hide_widget_window,
            toggle_widget_window,
            set_widget_always_on_top,
            resize_widget_window,
            reset_widget_position,
            open_main_with_draft,
            read_import_file,
            save_android_backup_zip
        ])
        .run(tauri::generate_context!())
        .expect("error while running My Ivy Wallet desktop application");
}
