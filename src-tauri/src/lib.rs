mod bible_db;
mod books;
mod hymnal;
mod projector;
mod remote_server;

use bible_db::{CatalogEntry, RemoteLanguageGroup, VerseRow, VersionInfo};
use books::BookMeta;
use projector::{ManagedProjectorState, ProjectorState};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Manager, WindowEvent};

pub(crate) fn resolve_db_path(app: &AppHandle) -> Result<PathBuf, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data directory: {e}"))?;
    Ok(app_data_dir.join("iglesiapp_bibles.sqlite"))
}

#[tauri::command]
fn get_bible_books() -> Vec<BookMeta> {
    books::get_all_books()
}

#[tauri::command]
async fn get_bible_catalog(app: AppHandle) -> Result<Vec<CatalogEntry>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .build()
        .ok();

    let remote_groups = match client {
        Some(http) => match http.get(bible_db::BOLLS_LANGUAGES_URL).send().await {
            Ok(resp) if resp.status().is_success() => {
                resp.json::<Vec<RemoteLanguageGroup>>().await.ok()
            }
            _ => None,
        },
        None => None,
    };

    let db_path = resolve_db_path(&app)?;
    let conn = bible_db::open_db(&db_path)?;
    bible_db::build_catalog(&conn, remote_groups)
}

#[tauri::command]
fn get_installed_versions(app: AppHandle) -> Result<Vec<VersionInfo>, String> {
    let db_path = resolve_db_path(&app)?;
    let conn = bible_db::open_db(&db_path)?;
    bible_db::get_installed_versions(&conn)
}

#[tauri::command]
fn get_chapters_for_book(
    app: AppHandle,
    version_id: String,
    book: i32,
) -> Result<Vec<i32>, String> {
    let db_path = resolve_db_path(&app)?;
    let conn = bible_db::open_db(&db_path)?;
    bible_db::get_chapters_for_book(&conn, &version_id, book)
}

#[tauri::command]
fn get_chapter_verses(
    app: AppHandle,
    version_id: String,
    book: i32,
    chapter: i32,
) -> Result<Vec<VerseRow>, String> {
    let db_path = resolve_db_path(&app)?;
    let conn = bible_db::open_db(&db_path)?;
    bible_db::get_chapter_verses(&conn, &version_id, book, chapter)
}

#[tauri::command]
fn search_bible_text(
    app: AppHandle,
    version_id: String,
    query: String,
    limit: Option<i64>,
) -> Result<Vec<VerseRow>, String> {
    let db_path = resolve_db_path(&app)?;
    let conn = bible_db::open_db(&db_path)?;
    bible_db::search_verses(&conn, &version_id, &query, limit.unwrap_or(50))
}

#[tauri::command]
async fn download_bible_version(
    app: AppHandle,
    version_id: String,
    version_name: String,
    language: String,
) -> Result<VersionInfo, String> {
    let cleaned_id = version_id.trim();
    if cleaned_id.is_empty() {
        return Err("Version ID is required.".to_string());
    }

    let url = bible_db::translation_download_url(cleaned_id);
    let response = reqwest::get(&url)
        .await
        .map_err(|e| format!("Network error downloading {cleaned_id}: {e}"))?;

    if !response.status().is_success() {
        return Err(format!(
            "Failed to download {cleaned_id} (HTTP {})",
            response.status()
        ));
    }

    let body = response
        .text()
        .await
        .map_err(|e| format!("Failed to read response body: {e}"))?;

    let verses = bible_db::parse_verses_from_json(&body)?;
    if verses.is_empty() {
        return Err(format!(
            "Downloaded file for {cleaned_id} contained no verses."
        ));
    }

    let display_name = if version_name.trim().is_empty() {
        cleaned_id.to_string()
    } else {
        version_name.trim().to_string()
    };
    let display_language = if language.trim().is_empty() {
        "Desconocido".to_string()
    } else {
        language.trim().to_string()
    };

    let db_path = resolve_db_path(&app)?;
    let mut conn = bible_db::open_db(&db_path)?;
    bible_db::store_version(
        &mut conn,
        cleaned_id,
        &display_name,
        &display_language,
        &url,
        &verses,
    )
}

#[tauri::command]
fn import_bible_json(
    app: AppHandle,
    file_path: String,
    version_id: String,
    version_name: String,
    language: String,
) -> Result<VersionInfo, String> {
    let cleaned_id = version_id.trim().to_uppercase();
    let cleaned_name = version_name.trim();
    if cleaned_id.is_empty() || cleaned_name.is_empty() {
        return Err("Version ID and name are required.".to_string());
    }

    let raw_json =
        fs::read_to_string(&file_path).map_err(|e| format!("Failed to read file: {e}"))?;
    let verses = bible_db::parse_verses_from_json(&raw_json)?;

    let db_path = resolve_db_path(&app)?;
    let mut conn = bible_db::open_db(&db_path)?;
    bible_db::store_version(
        &mut conn,
        &cleaned_id,
        cleaned_name,
        language.trim(),
        "local",
        &verses,
    )
}

#[tauri::command]
fn delete_bible_version(app: AppHandle, version_id: String) -> Result<(), String> {
    let db_path = resolve_db_path(&app)?;
    let conn = bible_db::open_db(&db_path)?;
    bible_db::delete_version(&conn, &version_id)
}

#[tauri::command]
fn write_text_file(file_path: String, content: String) -> Result<(), String> {
    fs::write(&file_path, content).map_err(|e| format!("Failed to write file: {e}"))
}

#[tauri::command]
fn read_text_file(file_path: String) -> Result<String, String> {
    fs::read_to_string(&file_path).map_err(|e| format!("Failed to read file: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ManagedProjectorState(Mutex::new(ProjectorState::default())))
        .manage(remote_server::ManagedRemoteServerState::new())
        .setup(|app| {
            let hymnal_state = hymnal::init_hymnal_state(app.handle());
            app.manage(hymnal::ManagedHymnalState(Mutex::new(hymnal_state)));
            let bg_video_state = projector::init_bg_video_state(app.handle());
            app.manage(projector::ManagedBgVideoState(Mutex::new(bg_video_state)));
            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol("hymnal", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                let response = hymnal::handle_hymnal_request(&app, request);
                responder.respond(response);
            });
        })
        .register_asynchronous_uri_scheme_protocol("bgmedia", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn_blocking(move || {
                let response = projector::handle_bgmedia_request(&app, request);
                responder.respond(response);
            });
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { .. } = event {
                    if let Some(projector) = window.app_handle().get_webview_window("projector") {
                        let _ = projector.close();
                    }
                    let app_handle = window.app_handle().clone();
                    let runtime = app_handle
                        .state::<remote_server::ManagedRemoteServerState>()
                        .0
                        .clone();
                    tauri::async_runtime::spawn(async move {
                        let _ = remote_server::shutdown_runtime(&app_handle, &runtime).await;
                    });
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_bible_books,
            get_bible_catalog,
            get_installed_versions,
            get_chapters_for_book,
            get_chapter_verses,
            search_bible_text,
            download_bible_version,
            import_bible_json,
            delete_bible_version,
            write_text_file,
            read_text_file,
            projector::get_available_monitors,
            projector::open_projector_window,
            projector::close_projector_window,
            projector::set_projector_visibility,
            projector::update_projector_state,
            projector::get_projector_state,
            projector::save_projector_background_image,
            projector::save_projector_background_data_url,
            projector::load_projector_background_image,
            projector::clear_projector_background_image,
            projector::register_background_video,
            hymnal::get_hymnal_audio_folders,
            hymnal::set_hymnal_audio_folder,
            hymnal::clear_hymnal_audio_folder,
            hymnal::load_hymnal_settings,
            hymnal::save_hymnal_settings,
            hymnal::read_image_as_data_url,
            remote_server::start_remote_server,
            remote_server::stop_remote_server,
            remote_server::get_remote_server_status,
            remote_server::get_connected_clients,
            remote_server::update_client_permissions,
            remote_server::kick_remote_client,
            remote_server::update_remote_live_state,
            remote_server::set_remote_hymn_catalog
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
