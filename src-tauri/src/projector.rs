use serde::{Deserialize, Serialize};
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
}

impl Default for ProjectorStyle {
    fn default() -> Self {
        Self {
            background_color: "#000000".to_string(),
            text_color: "#ffffff".to_string(),
            font_family: "Inter, 'Segoe UI', system-ui, sans-serif".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProjectedVerse {
    pub reference: String,
    pub version_id: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ProjectorState {
    pub verse: Option<ProjectedVerse>,
    pub style: ProjectorStyle,
    pub is_blanked: bool,
}

pub struct ManagedProjectorState(pub Mutex<ProjectorState>);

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
pub async fn set_projector_visibility(app: AppHandle, visible: bool) -> Result<(), String> {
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
