use crate::hymnal;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::collections::HashMap;
use std::fs;
use std::hash::{Hash, Hasher};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::http::{Method, Request, Response, StatusCode};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Position, Size, WebviewUrl,
    WebviewWindowBuilder,
};

const BG_VIDEOS_FILE: &str = "bg_videos.json";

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
    #[serde(default = "default_text_align")]
    pub text_align: String,
    #[serde(default)]
    pub background_image: Option<String>,
    #[serde(default)]
    pub background_video: Option<String>,
    #[serde(default = "default_true")]
    pub bg_video_loop: bool,
    #[serde(default = "default_true")]
    pub bg_video_fade: bool,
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
    #[serde(default = "default_true")]
    pub show_verse_reference: bool,
    #[serde(default = "default_true")]
    pub show_verse_version: bool,
    #[serde(default = "default_meta_position")]
    pub verse_meta_position: String,
    #[serde(default = "default_hundred")]
    pub verse_meta_font_size: f32,
}

fn default_true() -> bool {
    true
}

fn default_meta_position() -> String {
    "bottom".to_string()
}

fn default_text_align() -> String {
    "center".to_string()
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
            text_align: "center".to_string(),
            background_image: None,
            background_video: None,
            bg_video_loop: true,
            bg_video_fade: true,
            bg_blur: 0.0,
            bg_brightness: 100.0,
            bg_contrast: 100.0,
            bg_saturate: 100.0,
            bg_overlay_opacity: 35.0,
            show_verse_reference: true,
            show_verse_version: true,
            verse_meta_position: "bottom".to_string(),
            verse_meta_font_size: 100.0,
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
    pub image_file: Option<String>,
    #[serde(default)]
    pub use_slide_image: Option<bool>,
    #[serde(default)]
    pub media_revision: Option<u64>,
    #[serde(default)]
    pub style: Option<ProjectorStyle>,
    #[serde(default)]
    pub show_footer_title: Option<bool>,
    #[serde(default)]
    pub footer_font_size: Option<f32>,
    #[serde(default)]
    pub show_hymn_number: Option<bool>,
    #[serde(default)]
    pub show_current_stanza: Option<bool>,
    #[serde(default)]
    pub slide_fade_transition: Option<bool>,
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

pub struct ManagedBgVideoState(pub Mutex<HashMap<String, PathBuf>>);

fn resolve_app_data_file(app: &AppHandle, file_name: &str) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join(file_name))
}

fn resolve_bg_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    resolve_app_data_file(app, "projector_background.dat")
}

fn resolve_bg_videos_path(app: &AppHandle) -> Result<PathBuf, String> {
    resolve_app_data_file(app, BG_VIDEOS_FILE)
}

fn normalize_display_path(path: &Path) -> String {
    let raw = path.to_string_lossy();
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

fn validate_video_extension(path: &Path) -> Result<&'static str, String> {
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase());
    match ext.as_deref() {
        Some("mp4") => Ok("mp4"),
        Some("webm") => Ok("webm"),
        Some("mov") => Ok("mov"),
        Some("m4v") => Ok("m4v"),
        _ => Err("Formato de video no compatible. Usa MP4, WEBM, MOV o M4V.".to_string()),
    }
}

fn video_mime_for_path(path: &Path) -> Option<&'static str> {
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase());
    match ext.as_deref() {
        Some("mp4") | Some("m4v") => Some("video/mp4"),
        Some("webm") => Some("video/webm"),
        Some("mov") => Some("video/quicktime"),
        _ => None,
    }
}

fn validate_bgmedia_video_id(video_id: &str) -> Result<&'static str, StatusCode> {
    if video_id.is_empty()
        || video_id.contains('\0')
        || video_id.contains('\\')
        || video_id.contains(':')
    {
        return Err(StatusCode::BAD_REQUEST);
    }

    if video_id.contains('/') || video_id.contains("..") || video_id.starts_with('.') {
        return Err(StatusCode::FORBIDDEN);
    }

    let path = Path::new(video_id);
    let mut components = path.components();
    match (components.next(), components.next()) {
        (Some(Component::Normal(_)), None) => {}
        _ => return Err(StatusCode::FORBIDDEN),
    }

    let has_stem = path
        .file_stem()
        .and_then(|stem| stem.to_str())
        .map(|stem| !stem.is_empty())
        .unwrap_or(false);
    if !has_stem {
        return Err(StatusCode::FORBIDDEN);
    }

    video_mime_for_path(path).ok_or(StatusCode::FORBIDDEN)
}

fn build_video_id(canonical_path: &Path, ext: &str) -> String {
    let mut hasher = DefaultHasher::new();
    canonical_path.to_string_lossy().hash(&mut hasher);
    let hash = hasher.finish();
    format!("vid_{hash:016x}.{ext}")
}

pub fn init_bg_video_state(app: &AppHandle) -> HashMap<String, PathBuf> {
    let Ok(cfg_path) = resolve_bg_videos_path(app) else {
        return HashMap::new();
    };
    if !cfg_path.exists() {
        return HashMap::new();
    }
    let Ok(raw) = fs::read_to_string(&cfg_path) else {
        return HashMap::new();
    };
    let Ok(parsed) = serde_json::from_str::<HashMap<String, String>>(&raw) else {
        return HashMap::new();
    };

    parsed
        .into_iter()
        .filter_map(|(video_id, path_str)| {
            let trimmed_id = video_id.trim().to_string();
            let trimmed_path = path_str.trim().to_string();
            if trimmed_path.is_empty() || validate_bgmedia_video_id(&trimmed_id).is_err() {
                return None;
            }
            Some((trimmed_id, PathBuf::from(trimmed_path)))
        })
        .collect()
}

fn save_bg_videos_map(app: &AppHandle, map: &HashMap<String, PathBuf>) -> Result<(), String> {
    let cfg_path = resolve_bg_videos_path(app)?;
    let serializable: HashMap<String, String> = map
        .iter()
        .map(|(k, v)| (k.clone(), normalize_display_path(v)))
        .collect();
    let json = serde_json::to_string_pretty(&serializable)
        .map_err(|e| format!("No se pudo guardar el registro de videos: {e}"))?;
    fs::write(cfg_path, json).map_err(|e| format!("No se pudo escribir bg_videos.json: {e}"))
}

#[tauri::command]
pub async fn register_background_video(
    app: AppHandle,
    state: tauri::State<'_, ManagedBgVideoState>,
    file_path: String,
) -> Result<String, String> {
    let trimmed = file_path.trim();
    if trimmed.is_empty() {
        return Err("Debes seleccionar un archivo de video válido.".to_string());
    }

    let candidate = PathBuf::from(trimmed);
    if !candidate.is_file() {
        return Err("El archivo de video seleccionado no existe o no es válido.".to_string());
    }
    let _ = validate_video_extension(&candidate)?;

    let canonical = fs::canonicalize(&candidate)
        .map_err(|e| format!("No se pudo acceder al video seleccionado: {e}"))?;
    if !canonical.is_file() {
        return Err("La ruta seleccionada no corresponde a un archivo de video.".to_string());
    }
    let ext = validate_video_extension(&canonical)?;
    let video_id = build_video_id(&canonical, ext);

    let mut guard = state
        .0
        .lock()
        .map_err(|_| "No se pudo bloquear el estado de videos de fondo.".to_string())?;
    let mut next_map = guard.clone();
    next_map.insert(video_id.clone(), canonical);
    save_bg_videos_map(&app, &next_map)?;
    *guard = next_map;

    Ok(video_id)
}

pub fn handle_bgmedia_request(app: &AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    if request.method() == Method::OPTIONS {
        return hymnal::status_response(StatusCode::NO_CONTENT);
    }

    if request.method() != Method::GET && request.method() != Method::HEAD {
        return hymnal::status_response(StatusCode::METHOD_NOT_ALLOWED);
    }

    let raw_path = request.uri().path().trim_start_matches('/');
    let Ok(decoded_id) = hymnal::percent_decode(raw_path) else {
        return hymnal::status_response(StatusCode::BAD_REQUEST);
    };

    let mime = match validate_bgmedia_video_id(&decoded_id) {
        Ok(mime) => mime,
        Err(status) => return hymnal::status_response(status),
    };

    let resolved_path = {
        let state = app.state::<ManagedBgVideoState>();
        let Ok(guard) = state.0.lock() else {
            return hymnal::status_response(StatusCode::INTERNAL_SERVER_ERROR);
        };
        guard.get(&decoded_id).cloned()
    };

    let Some(file_path) = resolved_path else {
        return hymnal::status_response(StatusCode::NOT_FOUND);
    };
    if !file_path.is_file() {
        return hymnal::status_response(StatusCode::NOT_FOUND);
    }

    hymnal::serve_file_with_range(&request, &file_path, mime)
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_video_extension_accepts_supported_formats_and_rejects_others() {
        assert_eq!(validate_video_extension(Path::new("loop.mp4")), Ok("mp4"));
        assert_eq!(validate_video_extension(Path::new("LOOP.MP4")), Ok("mp4"));
        assert_eq!(validate_video_extension(Path::new("clip.webm")), Ok("webm"));
        assert_eq!(validate_video_extension(Path::new("clip.mov")), Ok("mov"));
        assert_eq!(validate_video_extension(Path::new("clip.m4v")), Ok("m4v"));

        assert!(validate_video_extension(Path::new("bg.jpg")).is_err());
        assert!(validate_video_extension(Path::new("audio.mp3")).is_err());
        assert!(validate_video_extension(Path::new("clip.avi")).is_err());
        assert!(validate_video_extension(Path::new("noext")).is_err());
    }

    #[test]
    fn validate_bgmedia_video_id_accepts_valid_and_blocks_invalid_paths() {
        assert_eq!(
            validate_bgmedia_video_id("vid_0123456789abcdef.mp4"),
            Ok("video/mp4")
        );
        assert_eq!(
            validate_bgmedia_video_id("vid_0123456789abcdef.m4v"),
            Ok("video/mp4")
        );
        assert_eq!(
            validate_bgmedia_video_id("vid_0123456789abcdef.webm"),
            Ok("video/webm")
        );
        assert_eq!(
            validate_bgmedia_video_id("vid_0123456789abcdef.mov"),
            Ok("video/quicktime")
        );

        assert_eq!(validate_bgmedia_video_id(""), Err(StatusCode::BAD_REQUEST));
        assert_eq!(
            validate_bgmedia_video_id("vid\0.mp4"),
            Err(StatusCode::BAD_REQUEST)
        );
        assert_eq!(
            validate_bgmedia_video_id(r"sub\vid.mp4"),
            Err(StatusCode::BAD_REQUEST)
        );
        assert_eq!(
            validate_bgmedia_video_id("C:vid.mp4"),
            Err(StatusCode::BAD_REQUEST)
        );
        assert_eq!(
            validate_bgmedia_video_id("sub/vid.mp4"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            validate_bgmedia_video_id("../secret.mp4"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            validate_bgmedia_video_id("vid..mp4"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            validate_bgmedia_video_id(".mp4"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            validate_bgmedia_video_id("vid_1234.exe"),
            Err(StatusCode::FORBIDDEN)
        );
    }
}
