use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Size, WebviewUrl,
    WebviewWindowBuilder,
};

#[derive(Debug, Clone, Serialize)]
pub struct MonitorInfo {
    pub index: usize,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub scale_factor: f64,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectorStyle {
    pub background_color: String,
    pub text_color: String,
    pub font_family: String,
    #[serde(default)]
    pub background_image: Option<String>,
    #[serde(default)]
    pub bg_blur: f32,
    #[serde(default = "default_hundred")]
    pub bg_brightness: f32,
    #[serde(default = "default_hundred")]
    pub bg_contrast: f32,
    #[serde(default = "default_hundred")]
    pub bg_saturate: f32,
    #[serde(default = "default_overlay")]
    pub bg_overlay_opacity: f32,
}

fn default_hundred() -> f32 {
    100.0
}

fn default_overlay() -> f32 {
    35.0
}

impl Default for ProjectorStyle {
    fn default() -> Self {
        Self {
            background_color: "#000000".to_string(),
            text_color: "#ffffff".to_string(),
            font_family: "Inter, 'Segoe UI', system-ui, sans-serif".to_string(),
            background_image: None,
            bg_blur: 0.0,
            bg_brightness: 100.0,
            bg_contrast: 100.0,
            bg_saturate: 100.0,
            bg_overlay_opacity: 35.0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectedVerse {
    pub reference: String,
    pub version_id: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectedHymnSlide {
    pub hymn_number: u32,
    pub padded_number: String,
    pub title: String,
    #[serde(default)]
    pub bible_reference: Option<String>,
    pub slide_index: u32,
    pub slide_count: u32,
    pub kind: String, // "cover" | "stanza" | "chorus" | "bridge" | "ending"
    pub label: String,
    pub lines: Vec<String>,
    pub text: String,
    #[serde(default)]
    pub style: Option<ProjectorStyle>,
    #[serde(default)]
    pub show_footer_title: Option<bool>,
    #[serde(default)]
    pub show_hymn_number: Option<bool>,
    #[serde(default)]
    pub show_current_stanza: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectorState {
    pub verse: Option<ProjectedVerse>,
    #[serde(default)]
    pub hymn_slide: Option<ProjectedHymnSlide>,
    pub style: ProjectorStyle,
    pub is_blanked: bool,
}

pub struct ManagedProjectorState(pub Mutex<ProjectorState>);

fn resolve_bg_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join("projector_background.dat"))
}

fn mime_for_path(path: &str) -> &'static str {
    let lower = path.to_ascii_lowercase();
    if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".webp") {
        "image/webp"
    } else if lower.ends_with(".gif") {
        "image/gif"
    } else {
        "image/jpeg"
    }
}

#[tauri::command]
pub async fn save_projector_background_image(
    app: AppHandle,
    file_path: String,
) -> Result<String, String> {
    let bytes = fs::read(&file_path).map_err(|e| format!("Failed to read image file: {e}"))?;
    let mime = mime_for_path(&file_path);
    let data_url = format!("data:{mime};base64,{}", STANDARD.encode(&bytes));

    let dest = resolve_bg_file_path(&app)?;
    fs::write(&dest, &data_url).map_err(|e| format!("Failed to save background image: {e}"))?;
    Ok(data_url)
}

#[tauri::command]
pub async fn load_projector_background_image(app: AppHandle) -> Result<Option<String>, String> {
    let dest = resolve_bg_file_path(&app)?;
    if !dest.exists() {
        return Ok(None);
    }
    let data_url =
        fs::read_to_string(&dest).map_err(|e| format!("Failed to read saved background: {e}"))?;
    if data_url.trim().is_empty() {
        Ok(None)
    } else {
        Ok(Some(data_url))
    }
}

#[tauri::command]
pub async fn save_projector_background_data_url(
    app: AppHandle,
    data_url: String,
) -> Result<(), String> {
    let dest = resolve_bg_file_path(&app)?;
    fs::write(&dest, &data_url).map_err(|e| format!("Failed to save background image: {e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn clear_projector_background_image(app: AppHandle) -> Result<(), String> {
    let dest = resolve_bg_file_path(&app)?;
    if dest.exists() {
        fs::remove_file(&dest).map_err(|e| format!("Failed to remove background image: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn get_available_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let monitors = app
        .available_monitors()
        .map_err(|e| format!("Failed to list monitors: {e}"))?;
    let primary = app.primary_monitor().ok().flatten();

    let result = monitors
        .into_iter()
        .enumerate()
        .map(|(index, monitor)| {
            let pos = monitor.position();
            let size = monitor.size();
            let is_primary = primary
                .as_ref()
                .map(|p| p.position().x == pos.x && p.position().y == pos.y && p.size() == size)
                .unwrap_or(index == 0);
            let name = monitor
                .name()
                .map(|n| n.to_string())
                .unwrap_or_else(|| format!("Pantalla {}", index + 1));

            MonitorInfo {
                index,
                name,
                width: size.width,
                height: size.height,
                x: pos.x,
                y: pos.y,
                scale_factor: monitor.scale_factor(),
                is_primary,
            }
        })
        .collect();

    Ok(result)
}

// Must be async so WebviewWindowBuilder::build does not deadlock the Windows main UI thread.
#[tauri::command]
pub async fn open_projector_window(app: AppHandle, monitor_index: usize) -> Result<(), String> {
    let monitors = app
        .available_monitors()
        .map_err(|e| format!("Failed to list monitors: {e}"))?;

    let target = monitors
        .get(monitor_index)
        .or_else(|| monitors.first())
        .ok_or_else(|| "No monitors detected.".to_string())?;

    let phys_pos = PhysicalPosition::new(target.position().x, target.position().y);
    let phys_size = PhysicalSize::new(target.size().width, target.size().height);

    if let Some(existing) = app.get_webview_window("projector") {
        let _ = existing.set_fullscreen(false);
        let _ = existing.set_position(Position::Physical(phys_pos));
        let _ = existing.set_size(Size::Physical(phys_size));
        let _ = existing.set_fullscreen(true);
        let _ = existing.show();
        return Ok(());
    }

    let window = WebviewWindowBuilder::new(
        &app,
        "projector",
        WebviewUrl::App("index.html?mode=projector".into()),
    )
    .title("IglesiApp — Proyección")
    .decorations(false)
    .resizable(false)
    .focused(false)
    .visible(false)
    .background_color(tauri::window::Color(0, 0, 0, 255))
    .build()
    .map_err(|e| format!("Failed to create projector window: {e}"))?;

    let _ = window.set_position(Position::Physical(phys_pos));
    let _ = window.set_size(Size::Physical(phys_size));
    let _ = window.set_fullscreen(true);
    let _ = window.show();

    Ok(())
}

#[tauri::command]
pub async fn close_projector_window(app: AppHandle) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("projector") {
        existing
            .destroy()
            .map_err(|e| format!("Failed to close projector window: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn set_projector_visibility(
    app: AppHandle,
    visible: bool,
    monitor_index: Option<usize>,
) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("projector") {
        if visible {
            let _ = existing.set_fullscreen(true);
            existing
                .show()
                .map_err(|e| format!("Failed to show projector window: {e}"))?;
        } else {
            existing
                .hide()
                .map_err(|e| format!("Failed to hide projector window: {e}"))?;
        }
    } else if visible {
        open_projector_window(app.clone(), monitor_index.unwrap_or(1)).await?;
    }

    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.emit("projector:visibility-changed", visible);
    }

    Ok(())
}

#[tauri::command]
pub async fn update_projector_state(
    app: AppHandle,
    state: tauri::State<'_, ManagedProjectorState>,
    payload: ProjectorState,
) -> Result<(), String> {
    {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "Failed to lock projector state".to_string())?;
        *guard = payload.clone();
    }

    if let Some(window) = app.get_webview_window("projector") {
        let _ = window.emit("projector:update", payload);
    }

    Ok(())
}

#[tauri::command]
pub async fn get_projector_state(
    state: tauri::State<'_, ManagedProjectorState>,
) -> Result<ProjectorState, String> {
    let guard = state
        .0
        .lock()
        .map_err(|_| "Failed to lock projector state".to_string())?;
    Ok(guard.clone())
}
