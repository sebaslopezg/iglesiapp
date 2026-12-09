use base64::{engine::general_purpose::STANDARD, Engine as _};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use tauri::http::{header, Method, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, State};

const HYMNAL_CONFIG_FILE: &str = "hymnal_config.json";
const HYMNAL_SETTINGS_FILE: &str = "hymnal_settings.json";
const MAX_OPEN_RANGE_CHUNK: u64 = 1024 * 1024;

#[derive(Debug, Clone, Default)]
pub struct HymnalMediaState {
    pub sung_dir: Option<PathBuf>,
    pub instrumental_dir: Option<PathBuf>,
}

pub struct ManagedHymnalState(pub Mutex<HymnalMediaState>);

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct StoredHymnalConfig {
    #[serde(default)]
    sung_dir: Option<String>,
    #[serde(default)]
    instrumental_dir: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct HymnalAudioFoldersStatus {
    pub sung_dir: Option<String>,
    pub instrumental_dir: Option<String>,
    pub sung_valid: bool,
    pub instrumental_valid: bool,
    pub sung_mp3_count: usize,
    pub instrumental_mp3_count: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum AudioTrackKind {
    Sung,
    Instrumental,
}

fn parse_track_type(track_type: &str) -> Result<AudioTrackKind, String> {
    match track_type.trim() {
        "sung" => Ok(AudioTrackKind::Sung),
        "instrumental" => Ok(AudioTrackKind::Instrumental),
        _ => Err("Tipo de pista inválido. Usa \"sung\" o \"instrumental\".".to_string()),
    }
}

fn resolve_app_data_file(app: &AppHandle, file_name: &str) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data directory: {e}"))?;
    Ok(dir.join(file_name))
}

fn resolve_config_path(app: &AppHandle) -> Result<PathBuf, String> {
    resolve_app_data_file(app, HYMNAL_CONFIG_FILE)
}

fn image_mime_for_path(path: &Path) -> Result<&'static str, String> {
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase());
    match ext.as_deref() {
        Some("png") => Ok("image/png"),
        Some("jpg") | Some("jpeg") => Ok("image/jpeg"),
        Some("webp") => Ok("image/webp"),
        _ => Err("Formato de imagen no compatible. Usa PNG, JPG, JPEG o WEBP.".to_string()),
    }
}

fn normalize_display_path(path: &Path) -> String {
    let raw = path.to_string_lossy();
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

fn is_mp3_file(path: &Path) -> bool {
    path.is_file()
        && path
            .extension()
            .and_then(|ext| ext.to_str())
            .map(|ext| ext.eq_ignore_ascii_case("mp3"))
            .unwrap_or(false)
}

fn inspect_audio_folder(dir: Option<&Path>) -> (Option<String>, bool, usize) {
    let Some(path) = dir else {
        return (None, false, 0);
    };
    let display = Some(normalize_display_path(path));
    if !path.is_dir() {
        return (display, false, 0);
    }
    let Ok(entries) = fs::read_dir(path) else {
        return (display, false, 0);
    };
    let mp3_count = entries
        .flatten()
        .filter(|entry| is_mp3_file(&entry.path()))
        .count();
    (display, true, mp3_count)
}

fn build_status(state: &HymnalMediaState) -> HymnalAudioFoldersStatus {
    let (sung_dir, sung_valid, sung_mp3_count) = inspect_audio_folder(state.sung_dir.as_deref());
    let (instrumental_dir, instrumental_valid, instrumental_mp3_count) =
        inspect_audio_folder(state.instrumental_dir.as_deref());

    HymnalAudioFoldersStatus {
        sung_dir,
        instrumental_dir,
        sung_valid,
        instrumental_valid,
        sung_mp3_count,
        instrumental_mp3_count,
    }
}

fn save_stored_config(app: &AppHandle, state: &HymnalMediaState) -> Result<(), String> {
    let cfg_path = resolve_config_path(app)?;
    let payload = StoredHymnalConfig {
        sung_dir: state.sung_dir.as_deref().map(normalize_display_path),
        instrumental_dir: state
            .instrumental_dir
            .as_deref()
            .map(normalize_display_path),
    };
    let json = serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("Failed to serialize hymnal config: {e}"))?;
    fs::write(cfg_path, json).map_err(|e| format!("Failed to save hymnal config: {e}"))
}

fn non_empty_path(raw: Option<String>) -> Option<PathBuf> {
    raw.map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
}

pub fn init_hymnal_state(app: &AppHandle) -> HymnalMediaState {
    if let Ok(cfg_path) = resolve_config_path(app) {
        if cfg_path.exists() {
            if let Ok(raw) = fs::read_to_string(&cfg_path) {
                if let Ok(parsed) = serde_json::from_str::<StoredHymnalConfig>(&raw) {
                    return HymnalMediaState {
                        sung_dir: non_empty_path(parsed.sung_dir),
                        instrumental_dir: non_empty_path(parsed.instrumental_dir),
                    };
                }
            }
        }
    }

    HymnalMediaState::default()
}

#[tauri::command]
pub fn get_hymnal_audio_folders(
    state: State<'_, ManagedHymnalState>,
) -> Result<HymnalAudioFoldersStatus, String> {
    let guard = state
        .0
        .lock()
        .map_err(|_| "Failed to lock hymnal media state".to_string())?;
    Ok(build_status(&guard))
}

#[tauri::command]
pub fn set_hymnal_audio_folder(
    app: AppHandle,
    state: State<'_, ManagedHymnalState>,
    track_type: String,
    path: String,
) -> Result<HymnalAudioFoldersStatus, String> {
    let track_kind = parse_track_type(&track_type)?;
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Debes seleccionar una carpeta válida.".to_string());
    }

    let candidate = PathBuf::from(trimmed);
    if !candidate.is_dir() {
        return Err("La ruta seleccionada no existe o no es una carpeta válida.".to_string());
    }

    let canonical = fs::canonicalize(&candidate)
        .map_err(|e| format!("No se pudo acceder a la carpeta seleccionada: {e}"))?;

    let mut guard = state
        .0
        .lock()
        .map_err(|_| "Failed to lock hymnal media state".to_string())?;

    let mut next_state = guard.clone();
    match track_kind {
        AudioTrackKind::Sung => next_state.sung_dir = Some(canonical),
        AudioTrackKind::Instrumental => next_state.instrumental_dir = Some(canonical),
    }

    save_stored_config(&app, &next_state)?;
    *guard = next_state;
    Ok(build_status(&guard))
}

#[tauri::command]
pub fn clear_hymnal_audio_folder(
    app: AppHandle,
    state: State<'_, ManagedHymnalState>,
    track_type: String,
) -> Result<HymnalAudioFoldersStatus, String> {
    let track_kind = parse_track_type(&track_type)?;
    let mut guard = state
        .0
        .lock()
        .map_err(|_| "Failed to lock hymnal media state".to_string())?;

    let mut next_state = guard.clone();
    match track_kind {
        AudioTrackKind::Sung => next_state.sung_dir = None,
        AudioTrackKind::Instrumental => next_state.instrumental_dir = None,
    }

    save_stored_config(&app, &next_state)?;
    *guard = next_state;
    Ok(build_status(&guard))
}

#[tauri::command]
pub fn load_hymnal_settings(app: AppHandle) -> Result<Option<String>, String> {
    let settings_path = resolve_app_data_file(&app, HYMNAL_SETTINGS_FILE)?;
    if !settings_path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&settings_path)
        .map_err(|e| format!("Failed to read hymnal settings: {e}"))?;
    if raw.trim().is_empty() {
        Ok(None)
    } else {
        Ok(Some(raw))
    }
}

#[tauri::command]
pub fn save_hymnal_settings(app: AppHandle, content: String) -> Result<(), String> {
    let settings_path = resolve_app_data_file(&app, HYMNAL_SETTINGS_FILE)?;
    fs::write(settings_path, content).map_err(|e| format!("Failed to save hymnal settings: {e}"))
}

#[tauri::command]
pub fn read_image_as_data_url(file_path: String) -> Result<String, String> {
    let trimmed = file_path.trim();
    if trimmed.is_empty() {
        return Err("Debes seleccionar una imagen válida.".to_string());
    }
    let path = Path::new(trimmed);
    let mime = image_mime_for_path(path)?;
    let bytes = fs::read(path).map_err(|e| format!("No se pudo leer la imagen: {e}"))?;
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(&bytes)))
}

fn find_child_file(parent: &Path, expected_name: &str) -> Option<PathBuf> {
    let direct = parent.join(expected_name);
    if direct.is_file() {
        return Some(direct);
    }

    let entries = fs::read_dir(parent).ok()?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_file() {
            if let Some(name) = entry.file_name().to_str() {
                if name.eq_ignore_ascii_case(expected_name) {
                    return Some(path);
                }
            }
        }
    }
    None
}

fn percent_decode(input: &str) -> Result<String, ()> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;

    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return Err(());
            }
            let hex_hi = (bytes[i + 1] as char).to_digit(16).ok_or(())?;
            let hex_lo = (bytes[i + 2] as char).to_digit(16).ok_or(())?;
            out.push(((hex_hi << 4) | hex_lo) as u8);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }

    String::from_utf8(out).map_err(|_| ())
}

fn parse_hymnal_audio_route(rel_path: &str) -> Result<(AudioTrackKind, &str), StatusCode> {
    if rel_path.is_empty()
        || rel_path.contains('\0')
        || rel_path.contains('\\')
        || rel_path.contains(':')
    {
        return Err(StatusCode::BAD_REQUEST);
    }

    let segments: Vec<&str> = rel_path.split('/').collect();
    if segments
        .iter()
        .any(|seg| seg.is_empty() || *seg == "." || *seg == "..")
    {
        return Err(StatusCode::FORBIDDEN);
    }

    if segments.len() != 2 {
        return Err(StatusCode::FORBIDDEN);
    }

    for component in Path::new(rel_path).components() {
        if !matches!(component, Component::Normal(_)) {
            return Err(StatusCode::FORBIDDEN);
        }
    }

    let track_kind = if segments[0].eq_ignore_ascii_case("sung") {
        AudioTrackKind::Sung
    } else if segments[0].eq_ignore_ascii_case("instrumental") {
        AudioTrackKind::Instrumental
    } else {
        return Err(StatusCode::FORBIDDEN);
    };

    let file_name = segments[1];
    let has_mp3_ext = Path::new(file_name)
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("mp3"))
        .unwrap_or(false);
    if !has_mp3_ext || file_name.len() <= 4 {
        return Err(StatusCode::FORBIDDEN);
    }

    Ok((track_kind, file_name))
}

fn resolve_audio_request_path(
    sung_dir: Option<&Path>,
    instrumental_dir: Option<&Path>,
    rel_path: &str,
) -> Result<PathBuf, StatusCode> {
    let (track_kind, file_name) = parse_hymnal_audio_route(rel_path)?;
    let target_dir = match track_kind {
        AudioTrackKind::Sung => sung_dir,
        AudioTrackKind::Instrumental => instrumental_dir,
    }
    .ok_or(StatusCode::NOT_FOUND)?;

    let canonical_dir = fs::canonicalize(target_dir).map_err(|_| StatusCode::NOT_FOUND)?;
    if !canonical_dir.is_dir() {
        return Err(StatusCode::NOT_FOUND);
    }

    let candidate = find_child_file(&canonical_dir, file_name).ok_or(StatusCode::NOT_FOUND)?;
    let canonical_file = fs::canonicalize(&candidate).map_err(|_| StatusCode::NOT_FOUND)?;
    if !canonical_file.starts_with(&canonical_dir) || !canonical_file.is_file() {
        return Err(StatusCode::FORBIDDEN);
    }

    Ok(canonical_file)
}

enum ParsedRange {
    Range(u64, u64),
    Unsatisfiable,
}

fn parse_byte_range(header_value: &str, total_len: u64) -> Option<ParsedRange> {
    let spec = header_value.trim().strip_prefix("bytes=")?;
    let first_range = spec.split(',').next()?.trim();
    let (start_str, end_str) = first_range.split_once('-')?;

    if total_len == 0 {
        return Some(ParsedRange::Unsatisfiable);
    }

    let start_str = start_str.trim();
    let end_str = end_str.trim();

    if start_str.is_empty() {
        let suffix: u64 = end_str.parse().ok()?;
        if suffix == 0 {
            return Some(ParsedRange::Unsatisfiable);
        }
        let start = total_len.saturating_sub(suffix);
        return Some(ParsedRange::Range(start, total_len - 1));
    }

    let start: u64 = start_str.parse().ok()?;
    if start >= total_len {
        return Some(ParsedRange::Unsatisfiable);
    }

    if end_str.is_empty() {
        let chunk_end = start
            .saturating_add(MAX_OPEN_RANGE_CHUNK - 1)
            .min(total_len - 1);
        return Some(ParsedRange::Range(start, chunk_end));
    }

    let end: u64 = end_str.parse().ok()?;
    if start > end {
        return Some(ParsedRange::Unsatisfiable);
    }

    Some(ParsedRange::Range(start, end.min(total_len - 1)))
}

fn status_response(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::ACCESS_CONTROL_ALLOW_METHODS, "GET, HEAD, OPTIONS")
        .header(header::ACCESS_CONTROL_ALLOW_HEADERS, "Range")
        .header(
            header::ACCESS_CONTROL_EXPOSE_HEADERS,
            "Content-Range, Accept-Ranges, Content-Length",
        )
        .body(Vec::new())
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

pub fn handle_hymnal_request(app: &AppHandle, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    if request.method() == Method::OPTIONS {
        return status_response(StatusCode::NO_CONTENT);
    }

    let is_head = request.method() == Method::HEAD;
    if !is_head && request.method() != Method::GET {
        return status_response(StatusCode::METHOD_NOT_ALLOWED);
    }

    let raw_path = request.uri().path().trim_start_matches('/');
    let Ok(decoded_path) = percent_decode(raw_path) else {
        return status_response(StatusCode::BAD_REQUEST);
    };

    let (sung_dir, instrumental_dir) = {
        let state = app.state::<ManagedHymnalState>();
        let Ok(guard) = state.0.lock() else {
            return status_response(StatusCode::INTERNAL_SERVER_ERROR);
        };
        (guard.sung_dir.clone(), guard.instrumental_dir.clone())
    };

    let file_path = match resolve_audio_request_path(
        sung_dir.as_deref(),
        instrumental_dir.as_deref(),
        &decoded_path,
    ) {
        Ok(path) => path,
        Err(status) => return status_response(status),
    };

    let Ok(mut file) = File::open(&file_path) else {
        return status_response(StatusCode::NOT_FOUND);
    };
    let Ok(metadata) = file.metadata() else {
        return status_response(StatusCode::INTERNAL_SERVER_ERROR);
    };

    let total_len = metadata.len();
    let mime = "audio/mpeg";

    if let Some(range_header) = request
        .headers()
        .get(header::RANGE)
        .and_then(|value| value.to_str().ok())
    {
        if let Some(parsed) = parse_byte_range(range_header, total_len) {
            match parsed {
                ParsedRange::Unsatisfiable => {
                    return Response::builder()
                        .status(StatusCode::RANGE_NOT_SATISFIABLE)
                        .header(header::CONTENT_RANGE, format!("bytes */{total_len}"))
                        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                        .body(Vec::new())
                        .unwrap_or_else(|_| Response::new(Vec::new()));
                }
                ParsedRange::Range(start, end) => {
                    let chunk_len = end - start + 1;
                    let mut body = Vec::new();
                    if !is_head {
                        if file.seek(SeekFrom::Start(start)).is_err() {
                            return status_response(StatusCode::INTERNAL_SERVER_ERROR);
                        }
                        body.reserve(chunk_len as usize);
                        if file.take(chunk_len).read_to_end(&mut body).is_err() {
                            return status_response(StatusCode::INTERNAL_SERVER_ERROR);
                        }
                    }

                    return Response::builder()
                        .status(StatusCode::PARTIAL_CONTENT)
                        .header(header::CONTENT_TYPE, mime)
                        .header(header::ACCEPT_RANGES, "bytes")
                        .header(
                            header::CONTENT_RANGE,
                            format!("bytes {start}-{end}/{total_len}"),
                        )
                        .header(header::CONTENT_LENGTH, chunk_len.to_string())
                        .header(header::CACHE_CONTROL, "private, max-age=300")
                        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
                        .header(header::ACCESS_CONTROL_ALLOW_METHODS, "GET, HEAD, OPTIONS")
                        .header(header::ACCESS_CONTROL_ALLOW_HEADERS, "Range")
                        .header(
                            header::ACCESS_CONTROL_EXPOSE_HEADERS,
                            "Content-Range, Accept-Ranges, Content-Length",
                        )
                        .body(body)
                        .unwrap_or_else(|_| Response::new(Vec::new()));
                }
            }
        }
    }

    let mut body = Vec::new();
    if !is_head {
        body.reserve(total_len as usize);
        if file.read_to_end(&mut body).is_err() {
            return status_response(StatusCode::INTERNAL_SERVER_ERROR);
        }
    }

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, mime)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, total_len.to_string())
        .header(header::CACHE_CONTROL, "private, max-age=300")
        .header(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*")
        .header(header::ACCESS_CONTROL_ALLOW_METHODS, "GET, HEAD, OPTIONS")
        .header(header::ACCESS_CONTROL_ALLOW_HEADERS, "Range")
        .header(
            header::ACCESS_CONTROL_EXPOSE_HEADERS,
            "Content-Range, Accept-Ranges, Content-Length",
        )
        .body(body)
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_byte_range_handles_open_suffix_and_closed_ranges() {
        assert!(matches!(
            parse_byte_range("bytes=0-", 5_000_000),
            Some(ParsedRange::Range(0, 1_048_575))
        ));
        assert!(matches!(
            parse_byte_range("bytes=100-199", 500),
            Some(ParsedRange::Range(100, 199))
        ));
        assert!(matches!(
            parse_byte_range("bytes=-100", 500),
            Some(ParsedRange::Range(400, 499))
        ));
        assert!(matches!(
            parse_byte_range("bytes=600-700", 500),
            Some(ParsedRange::Unsatisfiable)
        ));
    }

    #[test]
    fn percent_decode_decodes_spaces_and_slashes() {
        let decoded =
            percent_decode("sung%2F001%20-%20Cantad%20alegres%20al%20Senor.mp3").expect("valid utf8");
        assert_eq!(decoded, "sung/001 - Cantad alegres al Senor.mp3");
    }

    #[test]
    fn parse_hymnal_audio_route_accepts_sung_and_instrumental_mp3() {
        assert_eq!(
            parse_hymnal_audio_route("sung/001 - Cantad alegres al Senor.mp3"),
            Ok((AudioTrackKind::Sung, "001 - Cantad alegres al Senor.mp3"))
        );
        assert_eq!(
            parse_hymnal_audio_route("instrumental/150 - A Cristo doy mi canto.MP3"),
            Ok((AudioTrackKind::Instrumental, "150 - A Cristo doy mi canto.MP3"))
        );
    }

    #[test]
    fn parse_hymnal_audio_route_blocks_traversal_and_non_mp3() {
        assert_eq!(
            parse_hymnal_audio_route("../secret.mp3"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            parse_hymnal_audio_route("sung/../secret.mp3"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            parse_hymnal_audio_route("sung/sub/001.mp3"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            parse_hymnal_audio_route("001.mp3"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            parse_hymnal_audio_route("Letra/001/01.jpg"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            parse_hymnal_audio_route("sung/001.jpg"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            parse_hymnal_audio_route("instrumental/installer.exe"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            parse_hymnal_audio_route("sung/.mp3"),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(
            parse_hymnal_audio_route(r"sung\001.mp3"),
            Err(StatusCode::BAD_REQUEST)
        );
        assert_eq!(
            parse_hymnal_audio_route("sung/C:001.mp3"),
            Err(StatusCode::BAD_REQUEST)
        );
        assert_eq!(
            parse_hymnal_audio_route("sung/001\0.mp3"),
            Err(StatusCode::BAD_REQUEST)
        );
    }

    #[test]
    fn resolve_audio_request_path_resolves_configured_folders() {
        let unique = format!("iglesiapp_hymnal_test_{}", std::process::id());
        let base = std::env::temp_dir().join(unique);
        let sung_dir = base.join("sung_folder");
        let inst_dir = base.join("inst_folder");
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&sung_dir).expect("create sung dir");
        fs::create_dir_all(&inst_dir).expect("create inst dir");

        let sung_file = sung_dir.join("001 - Cantad alegres al Senor.mp3");
        let inst_file = inst_dir.join("150 - A Cristo doy mi canto.MP3");
        fs::write(&sung_file, b"sung-bytes").expect("write sung mp3");
        fs::write(&inst_file, b"inst-bytes").expect("write inst mp3");

        let resolved_sung = resolve_audio_request_path(
            Some(&sung_dir),
            Some(&inst_dir),
            "sung/001 - cantad alegres al senor.mp3",
        )
        .expect("should resolve sung case-insensitively");
        assert_eq!(
            resolved_sung,
            fs::canonicalize(&sung_file).expect("canonical sung")
        );

        let resolved_inst = resolve_audio_request_path(
            Some(&sung_dir),
            Some(&inst_dir),
            "instrumental/150 - A Cristo doy mi canto.mp3",
        )
        .expect("should resolve instrumental case-insensitively");
        assert_eq!(
            resolved_inst,
            fs::canonicalize(&inst_file).expect("canonical inst")
        );

        assert_eq!(
            resolve_audio_request_path(None, Some(&inst_dir), "sung/001 - Cantad alegres al Senor.mp3"),
            Err(StatusCode::NOT_FOUND)
        );

        let _ = fs::remove_dir_all(&base);
    }

    #[test]
    fn read_image_as_data_url_encodes_supported_formats_and_rejects_others() {
        let unique = format!("iglesiapp_hymnal_img_test_{}", std::process::id());
        let base = std::env::temp_dir().join(unique);
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).expect("create temp image dir");

        let png_path = base.join("bg.PNG");
        fs::write(&png_path, b"png-data").expect("write png");
        let encoded = read_image_as_data_url(png_path.to_string_lossy().into_owned())
            .expect("should encode png");
        assert!(encoded.starts_with("data:image/png;base64,"));

        let webp_path = base.join("bg.webp");
        fs::write(&webp_path, b"webp-data").expect("write webp");
        let encoded_webp = read_image_as_data_url(webp_path.to_string_lossy().into_owned())
            .expect("should encode webp");
        assert!(encoded_webp.starts_with("data:image/webp;base64,"));

        let txt_path = base.join("notes.txt");
        fs::write(&txt_path, b"hello").expect("write txt");
        assert!(read_image_as_data_url(txt_path.to_string_lossy().into_owned()).is_err());
        assert!(read_image_as_data_url(String::new()).is_err());

        let _ = fs::remove_dir_all(&base);
    }
}
