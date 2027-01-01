use crate::{bible_db, books, resolve_db_path};
use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::{ConnectInfo, Query, State};
use axum::http::StatusCode;
use axum::response::{Html, IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};
use tokio::net::TcpListener;
use tokio::sync::{mpsc, oneshot, Mutex, RwLock};
use uuid::Uuid;

const DEFAULT_PORT: u16 = 8765;
const MAX_NAME_LEN: usize = 40;
const REMOTE_CLIENT_HTML: &str = include_str!("../assets/remote.html");

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClientPermissions {
    pub can_control_bible: bool,
    pub can_control_hymnal: bool,
}

impl Default for ClientPermissions {
    fn default() -> Self {
        Self {
            can_control_bible: true,
            can_control_hymnal: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectedClientInfo {
    pub id: String,
    pub name: String,
    pub device_type: String,
    pub ip: String,
    pub connected_at: u64,
    pub permissions: ClientPermissions,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RemoteBibleState {
    pub version_id: String,
    pub book: i32,
    pub book_name: String,
    pub chapter: i32,
    pub verse_start: i32,
    pub verse_end: i32,
    pub reference: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteHymnSlideItem {
    pub index: u32,
    pub kind: String,
    pub label: String,
    pub lines: Vec<String>,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteHymnState {
    pub number: u32,
    pub padded_number: String,
    pub title: String,
    pub bible_reference: Option<String>,
    pub active_slide_index: usize,
    pub is_playing: bool,
    pub is_live: bool,
    pub slides: Vec<RemoteHymnSlideItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RemoteLiveState {
    pub active_mode: String,
    pub bible: Option<RemoteBibleState>,
    pub hymnal: Option<RemoteHymnState>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RemoteHymnCatalogItem {
    pub number: u32,
    pub padded_number: String,
    pub title: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RemoteServerStatus {
    pub running: bool,
    pub port: u16,
    pub urls: Vec<String>,
    pub client_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "action", rename_all = "snake_case")]
enum RemoteBibleCommandEvent {
    SelectVerse {
        version_id: String,
        book: i32,
        chapter: i32,
        verse: i32,
        verse_end: i32,
        client_id: String,
        client_name: String,
    },
    NavigateVerse {
        direction: i32,
        client_id: String,
        client_name: String,
    },
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "action", rename_all = "snake_case")]
enum RemoteHymnalCommandEvent {
    SelectHymn {
        hymn_number: u32,
        auto_play: bool,
        client_id: String,
        client_name: String,
    },
    SelectSlide {
        slide_index: usize,
        client_id: String,
        client_name: String,
    },
    Playback {
        playback_action: String,
        client_id: String,
        client_name: String,
    },
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ClientWsMessage {
    Register {
        name: String,
        #[serde(default)]
        device_type: Option<String>,
    },
    BibleSelectVerse {
        version_id: String,
        book: i32,
        chapter: i32,
        verse: i32,
        #[serde(default)]
        verse_end: Option<i32>,
    },
    BibleNavigateVerse {
        direction: i32,
    },
    HymnalSelectHymn {
        hymn_number: u32,
        #[serde(default)]
        auto_play: bool,
    },
    HymnalSelectSlide {
        slide_index: usize,
    },
    HymnalPlayback {
        action: String,
    },
    Ping,
}

#[derive(Debug, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum ServerWsMessage {
    Registered {
        client_id: String,
        name: String,
        permissions: ClientPermissions,
        state: RemoteLiveState,
    },
    StateUpdate {
        state: RemoteLiveState,
    },
    PermissionsUpdated {
        permissions: ClientPermissions,
    },
    Kicked {
        reason: String,
    },
    Error {
        code: &'static str,
        message: String,
    },
    Pong,
}

struct ClientConnection {
    info: ConnectedClientInfo,
    tx: mpsc::UnboundedSender<Message>,
}

pub struct RemoteRuntime {
    running: RwLock<bool>,
    port: RwLock<u16>,
    shutdown_tx: Mutex<Option<oneshot::Sender<()>>>,
    clients: RwLock<HashMap<String, ClientConnection>>,
    live_state: RwLock<RemoteLiveState>,
    hymn_catalog: RwLock<Vec<RemoteHymnCatalogItem>>,
}

impl RemoteRuntime {
    fn new() -> Self {
        Self {
            running: RwLock::new(false),
            port: RwLock::new(DEFAULT_PORT),
            shutdown_tx: Mutex::new(None),
            clients: RwLock::new(HashMap::new()),
            live_state: RwLock::new(RemoteLiveState {
                active_mode: "none".to_string(),
                bible: None,
                hymnal: None,
            }),
            hymn_catalog: RwLock::new(Vec::new()),
        }
    }

    async fn build_status(&self) -> RemoteServerStatus {
        let running = *self.running.read().await;
        let port = *self.port.read().await;
        let client_count = self.clients.read().await.len();
        let urls = if running {
            collect_local_urls(port)
        } else {
            Vec::new()
        };
        RemoteServerStatus {
            running,
            port,
            urls,
            client_count,
        }
    }

    async fn list_clients(&self) -> Vec<ConnectedClientInfo> {
        let mut list: Vec<ConnectedClientInfo> = self
            .clients
            .read()
            .await
            .values()
            .map(|entry| entry.info.clone())
            .collect();
        list.sort_by_key(|c| c.connected_at);
        list
    }

    async fn broadcast(&self, msg: &ServerWsMessage) {
        let Ok(json) = serde_json::to_string(msg) else {
            return;
        };
        let clients = self.clients.read().await;
        for entry in clients.values() {
            let _ = entry.tx.send(Message::Text(json.clone().into()));
        }
    }
}

pub struct ManagedRemoteServerState(pub Arc<RemoteRuntime>);

impl ManagedRemoteServerState {
    pub fn new() -> Self {
        Self(Arc::new(RemoteRuntime::new()))
    }
}

#[derive(Clone)]
struct ServerContext {
    app: AppHandle,
    db_path: PathBuf,
    runtime: Arc<RemoteRuntime>,
}

fn unix_timestamp_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn collect_local_urls(port: u16) -> Vec<String> {
    let mut urls = Vec::new();
    if let Ok(interfaces) = local_ip_address::list_afinet_netifas() {
        for (_, ip) in interfaces {
            if let IpAddr::V4(v4) = ip {
                if !v4.is_loopback() && !v4.is_link_local() {
                    let url = format!("http://{v4}:{port}");
                    if !urls.contains(&url) {
                        urls.push(url);
                    }
                }
            }
        }
    }
    if urls.is_empty() {
        if let Ok(IpAddr::V4(v4)) = local_ip_address::local_ip() {
            if !v4.is_loopback() {
                urls.push(format!("http://{v4}:{port}"));
            }
        }
    }
    if urls.is_empty() {
        urls.push(format!("http://127.0.0.1:{port}"));
    }
    urls
}

fn emit_clients_changed(app: &AppHandle, clients: &[ConnectedClientInfo]) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.emit("remote:clients-changed", clients);
    }
}

fn emit_status_changed(app: &AppHandle, status: &RemoteServerStatus) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.emit("remote:server-status-changed", status);
    }
}

fn send_json_message(tx: &mpsc::UnboundedSender<Message>, msg: &ServerWsMessage) {
    if let Ok(json) = serde_json::to_string(msg) {
        let _ = tx.send(Message::Text(json.into()));
    }
}

fn normalize_device_type(raw: Option<String>) -> String {
    match raw.as_deref().map(|s| s.trim().to_ascii_lowercase()) {
        Some(ref s) if s == "mobile" => "mobile".to_string(),
        Some(ref s) if s == "desktop" => "desktop".to_string(),
        _ => "unknown".to_string(),
    }
}

fn json_error_response(status: StatusCode, message: String) -> Response {
    (status, Json(serde_json::json!({ "error": message }))).into_response()
}

async fn handle_index() -> Html<&'static str> {
    Html(REMOTE_CLIENT_HTML)
}

async fn handle_bible_books() -> impl IntoResponse {
    Json(books::get_all_books())
}

async fn handle_bible_versions(State(ctx): State<ServerContext>) -> Response {
    let db_path = ctx.db_path.clone();
    match tokio::task::spawn_blocking(move || {
        let conn = bible_db::open_db(&db_path)?;
        bible_db::get_installed_versions(&conn)
    })
    .await
    {
        Ok(Ok(versions)) => Json(versions).into_response(),
        Ok(Err(err)) => json_error_response(StatusCode::INTERNAL_SERVER_ERROR, err),
        Err(err) => json_error_response(StatusCode::INTERNAL_SERVER_ERROR, err.to_string()),
    }
}

#[derive(Debug, Deserialize)]
struct ChaptersQuery {
    version_id: String,
    book: i32,
}

async fn handle_bible_chapters(
    State(ctx): State<ServerContext>,
    Query(query): Query<ChaptersQuery>,
) -> Response {
    let db_path = ctx.db_path.clone();
    match tokio::task::spawn_blocking(move || {
        let conn = bible_db::open_db(&db_path)?;
        bible_db::get_chapters_for_book(&conn, &query.version_id, query.book)
    })
    .await
    {
        Ok(Ok(chapters)) => Json(chapters).into_response(),
        Ok(Err(err)) => json_error_response(StatusCode::INTERNAL_SERVER_ERROR, err),
        Err(err) => json_error_response(StatusCode::INTERNAL_SERVER_ERROR, err.to_string()),
    }
}

#[derive(Debug, Deserialize)]
struct VersesQuery {
    version_id: String,
    book: i32,
    chapter: i32,
}

async fn handle_bible_verses(
    State(ctx): State<ServerContext>,
    Query(query): Query<VersesQuery>,
) -> Response {
    let db_path = ctx.db_path.clone();
    match tokio::task::spawn_blocking(move || {
        let conn = bible_db::open_db(&db_path)?;
        bible_db::get_chapter_verses(&conn, &query.version_id, query.book, query.chapter)
    })
    .await
    {
        Ok(Ok(verses)) => Json(verses).into_response(),
        Ok(Err(err)) => json_error_response(StatusCode::INTERNAL_SERVER_ERROR, err),
        Err(err) => json_error_response(StatusCode::INTERNAL_SERVER_ERROR, err.to_string()),
    }
}

#[derive(Debug, Deserialize)]
struct SearchQuery {
    version_id: String,
    q: String,
    limit: Option<i64>,
}

async fn handle_bible_search(
    State(ctx): State<ServerContext>,
    Query(query): Query<SearchQuery>,
) -> Response {
    let db_path = ctx.db_path.clone();
    let limit = query.limit.unwrap_or(50).clamp(1, 200);
    match tokio::task::spawn_blocking(move || {
        let conn = bible_db::open_db(&db_path)?;
        bible_db::search_verses(&conn, &query.version_id, &query.q, limit)
    })
    .await
    {
        Ok(Ok(rows)) => Json(rows).into_response(),
        Ok(Err(err)) => json_error_response(StatusCode::INTERNAL_SERVER_ERROR, err),
        Err(err) => json_error_response(StatusCode::INTERNAL_SERVER_ERROR, err.to_string()),
    }
}

async fn handle_hymn_catalog(State(ctx): State<ServerContext>) -> impl IntoResponse {
    let catalog = ctx.runtime.hymn_catalog.read().await.clone();
    Json(catalog)
}

async fn handle_ws_upgrade(
    ws: WebSocketUpgrade,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    State(ctx): State<ServerContext>,
) -> impl IntoResponse {
    let ip = addr.ip().to_string();
    ws.on_upgrade(move |socket| handle_ws_client(socket, ip, ctx))
}

async fn handle_ws_client(socket: WebSocket, ip: String, ctx: ServerContext) {
    let (mut ws_sender, mut ws_receiver) = socket.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<Message>();

    let writer_task = tokio::spawn(async move {
        while let Some(message) = rx.recv().await {
            if ws_sender.send(message).await.is_err() {
                break;
            }
        }
    });

    let mut client_id: Option<String> = None;
    let mut client_name = String::new();

    while let Some(Ok(frame)) = ws_receiver.next().await {
        let text = match frame {
            Message::Text(t) => t,
            Message::Close(_) => break,
            Message::Ping(payload) => {
                let _ = tx.send(Message::Pong(payload));
                continue;
            }
            _ => continue,
        };

        let parsed: ClientWsMessage = match serde_json::from_str(&text) {
            Ok(msg) => msg,
            Err(_) => {
                send_json_message(
                    &tx,
                    &ServerWsMessage::Error {
                        code: "INVALID_MESSAGE",
                        message: "Formato de mensaje inválido.".to_string(),
                    },
                );
                continue;
            }
        };

        if let ClientWsMessage::Ping = parsed {
            send_json_message(&tx, &ServerWsMessage::Pong);
            continue;
        }

        if client_id.is_none() {
            match parsed {
                ClientWsMessage::Register { name, device_type } => {
                    let cleaned: String = name.trim().chars().take(MAX_NAME_LEN).collect();
                    if cleaned.is_empty() {
                        send_json_message(
                            &tx,
                            &ServerWsMessage::Error {
                                code: "INVALID_NAME",
                                message: "Debes ingresar un nombre para conectarte.".to_string(),
                            },
                        );
                        continue;
                    }

                    let id = Uuid::new_v4().to_string();
                    let permissions = ClientPermissions::default();
                    let info = ConnectedClientInfo {
                        id: id.clone(),
                        name: cleaned.clone(),
                        device_type: normalize_device_type(device_type),
                        ip: ip.clone(),
                        connected_at: unix_timestamp_secs(),
                        permissions: permissions.clone(),
                    };

                    {
                        let mut clients = ctx.runtime.clients.write().await;
                        clients.insert(
                            id.clone(),
                            ClientConnection {
                                info,
                                tx: tx.clone(),
                            },
                        );
                    }

                    client_id = Some(id.clone());
                    client_name = cleaned.clone();

                    let current_state = ctx.runtime.live_state.read().await.clone();
                    send_json_message(
                        &tx,
                        &ServerWsMessage::Registered {
                            client_id: id,
                            name: cleaned,
                            permissions,
                            state: current_state,
                        },
                    );

                    let list = ctx.runtime.list_clients().await;
                    emit_clients_changed(&ctx.app, &list);
                }
                _ => {
                    send_json_message(
                        &tx,
                        &ServerWsMessage::Error {
                            code: "NOT_REGISTERED",
                            message: "Debes registrar el dispositivo antes de enviar comandos."
                                .to_string(),
                        },
                    );
                }
            }
            continue;
        }

        let current_client_id = client_id.clone().unwrap_or_default();
        let current_perms = {
            let clients = ctx.runtime.clients.read().await;
            match clients.get(&current_client_id) {
                Some(entry) => entry.info.permissions.clone(),
                None => break,
            }
        };

        match parsed {
            ClientWsMessage::Register { .. } | ClientWsMessage::Ping => {}
            ClientWsMessage::BibleSelectVerse {
                version_id,
                book,
                chapter,
                verse,
                verse_end,
            } => {
                if !current_perms.can_control_bible {
                    send_json_message(
                        &tx,
                        &ServerWsMessage::Error {
                            code: "PERMISSION_DENIED",
                            message: "No tienes permiso del host para controlar la Biblia."
                                .to_string(),
                        },
                    );
                    continue;
                }
                let payload = RemoteBibleCommandEvent::SelectVerse {
                    version_id,
                    book,
                    chapter,
                    verse,
                    verse_end: verse_end.unwrap_or(verse),
                    client_id: current_client_id,
                    client_name: client_name.clone(),
                };
                if let Some(win) = ctx.app.get_webview_window("main") {
                    let _ = win.emit("remote:bible-command", payload);
                }
            }
            ClientWsMessage::BibleNavigateVerse { direction } => {
                if !current_perms.can_control_bible {
                    send_json_message(
                        &tx,
                        &ServerWsMessage::Error {
                            code: "PERMISSION_DENIED",
                            message: "No tienes permiso del host para controlar la Biblia."
                                .to_string(),
                        },
                    );
                    continue;
                }
                let normalized_dir = if direction < 0 { -1 } else { 1 };
                let payload = RemoteBibleCommandEvent::NavigateVerse {
                    direction: normalized_dir,
                    client_id: current_client_id,
                    client_name: client_name.clone(),
                };
                if let Some(win) = ctx.app.get_webview_window("main") {
                    let _ = win.emit("remote:bible-command", payload);
                }
            }
            ClientWsMessage::HymnalSelectHymn {
                hymn_number,
                auto_play,
            } => {
                if !current_perms.can_control_hymnal {
                    send_json_message(
                        &tx,
                        &ServerWsMessage::Error {
                            code: "PERMISSION_DENIED",
                            message: "No tienes permiso del host para cambiar himnos.".to_string(),
                        },
                    );
                    continue;
                }
                let payload = RemoteHymnalCommandEvent::SelectHymn {
                    hymn_number,
                    auto_play,
                    client_id: current_client_id,
                    client_name: client_name.clone(),
                };
                if let Some(win) = ctx.app.get_webview_window("main") {
                    let _ = win.emit("remote:hymnal-command", payload);
                }
            }
            ClientWsMessage::HymnalSelectSlide { slide_index } => {
                if !current_perms.can_control_hymnal {
                    send_json_message(
                        &tx,
                        &ServerWsMessage::Error {
                            code: "PERMISSION_DENIED",
                            message: "No tienes permiso del host para cambiar himnos.".to_string(),
                        },
                    );
                    continue;
                }
                let payload = RemoteHymnalCommandEvent::SelectSlide {
                    slide_index,
                    client_id: current_client_id,
                    client_name: client_name.clone(),
                };
                if let Some(win) = ctx.app.get_webview_window("main") {
                    let _ = win.emit("remote:hymnal-command", payload);
                }
            }
            ClientWsMessage::HymnalPlayback { action } => {
                if !current_perms.can_control_hymnal {
                    send_json_message(
                        &tx,
                        &ServerWsMessage::Error {
                            code: "PERMISSION_DENIED",
                            message: "No tienes permiso del host para cambiar himnos.".to_string(),
                        },
                    );
                    continue;
                }
                if action != "toggle_play" && action != "stop" {
                    send_json_message(
                        &tx,
                        &ServerWsMessage::Error {
                            code: "INVALID_ACTION",
                            message: "Acción de reproducción no válida.".to_string(),
                        },
                    );
                    continue;
                }
                let payload = RemoteHymnalCommandEvent::Playback {
                    playback_action: action,
                    client_id: current_client_id,
                    client_name: client_name.clone(),
                };
                if let Some(win) = ctx.app.get_webview_window("main") {
                    let _ = win.emit("remote:hymnal-command", payload);
                }
            }
        }
    }

    writer_task.abort();
    if let Some(id) = client_id {
        let removed = ctx.runtime.clients.write().await.remove(&id).is_some();
        if removed {
            let list = ctx.runtime.list_clients().await;
            emit_clients_changed(&ctx.app, &list);
        }
    }
}

pub async fn shutdown_runtime(app: &AppHandle, runtime: &Arc<RemoteRuntime>) -> RemoteServerStatus {
    let shutdown_tx = runtime.shutdown_tx.lock().await.take();
    {
        let mut clients = runtime.clients.write().await;
        for (_, entry) in clients.drain() {
            send_json_message(
                &entry.tx,
                &ServerWsMessage::Kicked {
                    reason: "El servidor fue detenido por el host.".to_string(),
                },
            );
            let _ = entry.tx.send(Message::Close(None));
        }
    }
    if let Some(tx) = shutdown_tx {
        let _ = tx.send(());
    }
    *runtime.running.write().await = false;

    let status = runtime.build_status().await;
    emit_clients_changed(app, &[]);
    emit_status_changed(app, &status);
    status
}

#[tauri::command]
pub async fn start_remote_server(
    app: AppHandle,
    state: tauri::State<'_, ManagedRemoteServerState>,
    port: Option<u16>,
) -> Result<RemoteServerStatus, String> {
    let runtime = state.0.clone();
    if *runtime.running.read().await {
        return Ok(runtime.build_status().await);
    }

    let target_port = port.unwrap_or(DEFAULT_PORT);
    if target_port < 1024 {
        return Err("El puerto debe ser mayor o igual a 1024.".to_string());
    }

    let db_path = resolve_db_path(&app)?;
    let listener = TcpListener::bind(("0.0.0.0", target_port))
        .await
        .map_err(|e| format!("No se pudo iniciar el servidor en el puerto {target_port}: {e}"))?;

    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();
    {
        *runtime.port.write().await = target_port;
        *runtime.running.write().await = true;
        *runtime.shutdown_tx.lock().await = Some(shutdown_tx);
    }

    let ctx = ServerContext {
        app: app.clone(),
        db_path,
        runtime: runtime.clone(),
    };

    let router = Router::new()
        .route("/", get(handle_index))
        .route("/api/bible/books", get(handle_bible_books))
        .route("/api/bible/versions", get(handle_bible_versions))
        .route("/api/bible/chapters", get(handle_bible_chapters))
        .route("/api/bible/verses", get(handle_bible_verses))
        .route("/api/bible/search", get(handle_bible_search))
        .route("/api/hymns/catalog", get(handle_hymn_catalog))
        .route("/ws", get(handle_ws_upgrade))
        .with_state(ctx);

    let app_for_task = app.clone();
    let runtime_for_task = runtime.clone();
    tauri::async_runtime::spawn(async move {
        let server = axum::serve(
            listener,
            router.into_make_service_with_connect_info::<SocketAddr>(),
        )
        .with_graceful_shutdown(async move {
            let _ = shutdown_rx.await;
        });

        let _ = server.await;
        *runtime_for_task.running.write().await = false;
        let status = runtime_for_task.build_status().await;
        emit_status_changed(&app_for_task, &status);
    });

    let status = runtime.build_status().await;
    emit_status_changed(&app, &status);
    Ok(status)
}

#[tauri::command]
pub async fn stop_remote_server(
    app: AppHandle,
    state: tauri::State<'_, ManagedRemoteServerState>,
) -> Result<RemoteServerStatus, String> {
    let runtime = state.0.clone();
    Ok(shutdown_runtime(&app, &runtime).await)
}

#[tauri::command]
pub async fn get_remote_server_status(
    state: tauri::State<'_, ManagedRemoteServerState>,
) -> Result<RemoteServerStatus, String> {
    Ok(state.0.build_status().await)
}

#[tauri::command]
pub async fn get_connected_clients(
    state: tauri::State<'_, ManagedRemoteServerState>,
) -> Result<Vec<ConnectedClientInfo>, String> {
    Ok(state.0.list_clients().await)
}

#[tauri::command]
pub async fn update_client_permissions(
    app: AppHandle,
    state: tauri::State<'_, ManagedRemoteServerState>,
    client_id: String,
    permissions: ClientPermissions,
) -> Result<Vec<ConnectedClientInfo>, String> {
    let runtime = state.0.clone();
    {
        let mut clients = runtime.clients.write().await;
        let entry = clients
            .get_mut(&client_id)
            .ok_or_else(|| "El dispositivo ya no está conectado.".to_string())?;
        entry.info.permissions = permissions.clone();
        send_json_message(
            &entry.tx,
            &ServerWsMessage::PermissionsUpdated { permissions },
        );
    }

    let list = runtime.list_clients().await;
    emit_clients_changed(&app, &list);
    Ok(list)
}

#[tauri::command]
pub async fn kick_remote_client(
    app: AppHandle,
    state: tauri::State<'_, ManagedRemoteServerState>,
    client_id: String,
) -> Result<Vec<ConnectedClientInfo>, String> {
    let runtime = state.0.clone();
    if let Some(entry) = runtime.clients.write().await.remove(&client_id) {
        send_json_message(
            &entry.tx,
            &ServerWsMessage::Kicked {
                reason: "Has sido expulsado por el host.".to_string(),
            },
        );
        let _ = entry.tx.send(Message::Close(None));
    }

    let list = runtime.list_clients().await;
    emit_clients_changed(&app, &list);
    Ok(list)
}

#[tauri::command]
pub async fn update_remote_live_state(
    state: tauri::State<'_, ManagedRemoteServerState>,
    payload: RemoteLiveState,
) -> Result<(), String> {
    let runtime = state.0.clone();
    {
        *runtime.live_state.write().await = payload.clone();
    }
    runtime
        .broadcast(&ServerWsMessage::StateUpdate { state: payload })
        .await;
    Ok(())
}

#[tauri::command]
pub async fn set_remote_hymn_catalog(
    state: tauri::State<'_, ManagedRemoteServerState>,
    items: Vec<RemoteHymnCatalogItem>,
) -> Result<(), String> {
    *state.0.hymn_catalog.write().await = items;
    Ok(())
}
