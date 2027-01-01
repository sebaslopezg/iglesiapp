# Especificación de Implementación: Servidor WebSocket y Control Remoto en IglesiApp

> **Propósito de este documento**: Guía paso a paso, autocontenida y exacta para que un agente ligero implemente un servidor WebSocket + HTTP embebido en **IglesiApp** (Tauri v2 + Rust + React 19 + TypeScript + Tailwind CSS v4), permitiendo que celulares o PCs en la red local (LAN/Wi-Fi) vean la Biblia y el Himnario en vivo, controlen la Biblia, y (solo con permiso del host) controlen el Himnario.

---

## 1. Reglas y Convenciones del Proyecto (Obligatorias)

Antes de modificar código, respeta estrictamente `AGENTS.md` y `DESIGN.md`:

1. **Idioma**:
   - Código, identificadores, tipos, comentarios y eventos internos: **inglés**.
   - Textos visibles en la interfaz (UI host y UI cliente móvil/web) y mensajes de error al usuario: **español**.
2. **Placeholders**:
   - **Nunca** pongas texto de ejemplo en atributos `placeholder` de `<input>`, `<select>` o `<textarea>`. Usa siempre `placeholder=""` o omítelo, y coloca etiquetas `<label>` externas.
3. **Estilos (`DESIGN.md`)**:
   - Tipografía siempre `sans-serif`.
   - Soporta modo claro (`bg-slate-50`, `bg-white`, `text-slate-900`, `border-slate-200`) y modo oscuro (`dark:bg-slate-950`, `dark:bg-slate-900`, `dark:text-slate-100`, `dark:border-slate-800`).
   - Color primario con tokens `primary-50`, `primary-500`, `primary-600`, `primary-700`, `dark:bg-primary-500`, etc.
   - Todos los `<input>` deben tener bordes redondeados (`rounded-xl` o `rounded-lg`), borde explícito (`border border-slate-300 dark:border-slate-700 shadow-sm`), fondo (`bg-white dark:bg-slate-900`) y focus ring.
4. **Offline-first**:
   - El cliente web móvil/PC **no debe depender de CDNs externos** (ni Google Fonts, ni Tailwind CDN, ni librerías remotas). Todo el CSS/JS del cliente remoto debe servirse localmente desde el servidor embebido de IglesiApp.
5. **Comentarios**:
   - Pocos comentarios; solo en lógica no obvia.

---

## 2. Resumen de Requisitos Funcionales

1. **IglesiApp actúa como servidor (Host)**:
   - Un servidor HTTP + WebSocket embebido en Rust (`src-tauri/src/remote_server.rs`) escucha en `0.0.0.0:<puerto>` (puerto por defecto: `8765`, configurable).
   - Al abrir `http://<IP_LOCAL>:<puerto>` desde un celular o PC en la misma red Wi-Fi/LAN, se carga una aplicación web responsiva (sin instalar nada en el celular) que se conecta vía WebSocket a `ws://<IP_LOCAL>:<puerto>/ws`.
2. **Identificación del dispositivo**:
   - Al entrar, el dispositivo debe ingresar un **nombre obligatorio** (ej. "Púlpito", "Celular Juan", "Laptop Sonido") antes de conectarse al WebSocket.
   - El nombre se guarda en `localStorage` del navegador cliente para facilitar reconexiones, pero siempre es editable antes de conectar.
   - El servidor valida que el nombre no esté vacío (máx. 40 caracteres tras `trim()`).
3. **Permisos por dispositivo**:
   - Al conectarse un nuevo dispositivo, recibe por defecto:
     - `canControlBible: true` (puede buscar y cambiar versículos en el host).
     - `canControlHymnal: false` (solo puede ver el himno actual y su letra; **no** puede cambiar ni reproducir himnos ni diapositivas sin permiso del host).
   - El host puede activar o desactivar ambos permisos en tiempo real para cada dispositivo conectado.
   - **La validación de permisos es obligatoria en el servidor Rust**, no solo en la UI del cliente.
4. **Biblia en dispositivos conectados**:
   - Muestra el versículo actualmente activo/proyectado en el host.
   - Permite elegir versión instalada, libro y capítulo, o buscar por referencia (`Juan 3:16`) y por texto completo usando la base SQLite del host (`bible_db.rs`).
   - Si el dispositivo tiene `canControlBible: true`, tocar un versículo (o botones Anterior / Siguiente) envía el cambio al host para actualizar la vista y proyección.
   - Si `canControlBible: false`, el dispositivo puede leer y buscar localmente, pero las acciones de enviar/cambiar en el host quedan deshabilitadas.
5. **Himnario en dispositivos conectados**:
   - Muestra siempre el **himno actual** del host (número, título, referencia bíblica y **toda la letra organizada por diapositivas/estrofas**), resaltando en vivo la diapositiva/estrofa activa.
   - Si `canControlHymnal: false`: modo **solo lectura** (muestra aviso claro de que no tiene permiso para cambiar himnos).
   - Si `canControlHymnal: true`: desbloquea el buscador del catálogo de himnos (por número o título), permite seleccionar/cargar otro himno en el host, cambiar de diapositiva/estrofa (clic o Anterior/Siguiente) y pausar/reproducir/detener.
6. **Pestaña "Dispositivos" en el Host**:
   - Nueva pestaña en la barra superior de `App.tsx` junto a **Biblia** y **Himnario**, con contador de dispositivos conectados.
   - Permite iniciar/detener el servidor, cambiar el puerto, ver y copiar la dirección `http://<IP>:<puerto>` de la red local.
   - Muestra la lista de dispositivos conectados (nombre, tipo móvil/PC, IP, hora de conexión), con interruptores para **Controlar Biblia** y **Controlar Himnario**, y un botón **Expulsar** que desconecta inmediatamente al dispositivo.

---

## 3. Arquitectura Técnica

```
[Celular / PC en LAN]
   ├── HTTP GET /                  ──► HTML/CSS/JS autocontenido (embed via include_str!)
   ├── HTTP GET /api/bible/...     ──► Consultas directas a bible_db.rs (SQLite) y books.rs
   ├── HTTP GET /api/hymns/catalog ──► Catálogo ligero de himnos en memoria (RemoteServerState)
   └── WS /ws                      ──► Protocolo JSON bidireccional
                                          │
                                          ▼
                        [Rust: src-tauri/src/remote_server.rs]
                        - Valida registro, permisos y expulsiones
                        - Mantiene lista de clientes y estado en vivo
                        - Emite eventos Tauri al frontend Host:
                            • "remote:clients-changed"
                            • "remote:server-status-changed"
                            • "remote:bible-command"
                            • "remote:hymnal-command"
                                          │
                                          ▼
                         [React Host: src/App.tsx + Vistas]
                        - Sincroniza estado vivo ──► invoke("update_remote_live_state")
                        - Sincroniza catálogo    ──► invoke("set_remote_hymn_catalog")
                        - Ejecuta comandos en BibleViewer y HymnalView
                        - Gestiona servidor/clientes en DevicesView.tsx
```

---

## 4. Archivos a Crear y Modificar

### Archivos nuevos
1. `src-tauri/src/remote_server.rs` — Servidor Axum (HTTP + WebSocket), gestión de clientes, permisos, expulsión y comandos Tauri.
2. `src-tauri/assets/remote.html` — Cliente web responsivo autocontenido (HTML + CSS + JS vanilla, sin CDNs) servido en `GET /`.
3. `src/services/remoteService.ts` — Wrapper TypeScript de comandos y eventos Tauri para el servidor remoto.
4. `src/components/DevicesView.tsx` — Pestaña "Dispositivos" en el host.

### Archivos a modificar
1. `src-tauri/Cargo.toml` — Agregar dependencias `axum`, `tokio`, `futures-util`, `uuid`, `local-ip-address`.
2. `src-tauri/src/lib.rs` — Registrar módulo `remote_server`, estado `ManagedRemoteServerState`, comandos Tauri y apagado limpio al cerrar ventana `main`.
3. `src/App.tsx` — Agregar pestaña `devices` en `MainTab`, mantener `BibleViewer` montado con `hidden`, sincronizar estado en vivo y catálogo de himnos, y despachar comandos remotos hacia `BibleViewer` y `HymnalView`.
4. `src/components/BibleViewer.tsx` — Aceptar props `isActive` y `remoteCommand` + callback `onActiveBibleStateChange` para reportar estado actual al servidor remoto y responder a cambios desde clientes.
5. `src/components/HymnalView.tsx` — Aceptar prop `remoteCommand` + callback `onActiveHymnStateChange` para reportar el himno completo y la diapositiva activa al servidor remoto y ejecutar comandos de clientes con permiso.

---

## 5. Paso 1 — Dependencias en `src-tauri/Cargo.toml`

Agrega estas dependencias en `[dependencies]` dentro de `src-tauri/Cargo.toml`:

```toml
axum = { version = "0.8", features = ["ws"] }
tokio = { version = "1", features = ["sync", "net", "macros", "rt-multi-thread", "time"] }
futures-util = "0.3"
uuid = { version = "1", features = ["v4"] }
local-ip-address = "0.6"
```

---

## 6. Paso 2 — Protocolo de Mensajes WebSocket y REST

### 6.1 Endpoints HTTP REST (solo lectura, en el mismo puerto del servidor)

Todos responden JSON con `Content-Type: application/json`. Usa query params (`axum::extract::Query`) para compatibilidad exacta con `axum 0.8`:

| Método | Ruta | Parámetros | Respuesta |
|---|---|---|---|
| `GET` | `/` | — | `text/html; charset=utf-8` con `include_str!("../assets/remote.html")` |
| `GET` | `/api/bible/books` | — | `Vec<BookMeta>` (desde `books::get_all_books()`) |
| `GET` | `/api/bible/versions` | — | `Vec<VersionInfo>` (desde `bible_db::get_installed_versions`) |
| `GET` | `/api/bible/chapters` | `?version_id=RV1960&book=43` | `Vec<i32>` |
| `GET` | `/api/bible/verses` | `?version_id=RV1960&book=43&chapter=3` | `Vec<VerseRow>` |
| `GET` | `/api/bible/search` | `?version_id=RV1960&q=amor&limit=50` | `Vec<VerseRow>` |
| `GET` | `/api/hymns/catalog` | — | `Vec<RemoteHymnCatalogItem>` |

### 6.2 Mensajes WebSocket (`GET /ws`)

Todos los mensajes son objetos JSON con campo discriminador `"type"` (`#[serde(tag = "type", rename_all = "snake_case")]`).

#### Cliente ──► Servidor (`ClientWsMessage`)

1. **Registro inicial (obligatorio antes de cualquier otro mensaje)**:
```json
{
  "type": "register",
  "name": "Celular Púlpito",
  "device_type": "mobile"
}
```
(`device_type`: `"mobile"` | `"desktop"` | `"unknown"`)

2. **Seleccionar versículo de Biblia** (requiere `can_control_bible == true`):
```json
{
  "type": "bible_select_verse",
  "version_id": "RV1960",
  "book": 43,
  "chapter": 3,
  "verse": 16,
  "verse_end": 16
}
```

3. **Navegar versículo anterior/siguiente** (requiere `can_control_bible == true`):
```json
{
  "type": "bible_navigate_verse",
  "direction": 1
}
```
(`direction`: `-1` o `1`)

4. **Seleccionar himno** (requiere `can_control_hymnal == true`):
```json
{
  "type": "hymnal_select_hymn",
  "hymn_number": 1,
  "auto_play": false
}
```

5. **Cambiar diapositiva/estrofa del himno actual** (requiere `can_control_hymnal == true`):
```json
{
  "type": "hymnal_select_slide",
  "slide_index": 2
}
```
(`slide_index`: índice 0-based dentro del arreglo `slides` del himno actual)

6. **Control de reproducción de himno** (requiere `can_control_hymnal == true`):
```json
{
  "type": "hymnal_playback",
  "action": "toggle_play"
}
```
(`action`: `"toggle_play"` | `"stop"`)

7. **Ping opcional**:
```json
{ "type": "ping" }
```

#### Servidor ──► Cliente (`ServerWsMessage`)

1. **Confirmación de registro**:
```json
{
  "type": "registered",
  "client_id": "uuid-v4",
  "name": "Celular Púlpito",
  "permissions": {
    "can_control_bible": true,
    "can_control_hymnal": false
  },
  "state": { "...RemoteLiveState..." }
}
```

2. **Actualización de estado en vivo (broadcast a todos los registrados)**:
```json
{
  "type": "state_update",
  "state": { "...RemoteLiveState..." }
}
```

3. **Cambio de permisos (enviado solo al cliente afectado)**:
```json
{
  "type": "permissions_updated",
  "permissions": {
    "can_control_bible": true,
    "can_control_hymnal": true
  }
}
```

4. **Expulsión por el host (enviado antes de cerrar el socket)**:
```json
{
  "type": "kicked",
  "reason": "Has sido expulsado por el host."
}
```

5. **Error / permiso denegado**:
```json
{
  "type": "error",
  "code": "PERMISSION_DENIED",
  "message": "No tienes permiso del host para cambiar himnos."
}
```

6. **Pong**:
```json
{ "type": "pong" }
```

---

## 7. Paso 3 — Implementar `src-tauri/src/remote_server.rs`

Crea `src-tauri/src/remote_server.rs` con las siguientes estructuras exactas y lógica:

### 7.1 Estructuras de datos (`Serialize`, `Deserialize`, `Clone`)

```rust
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
    pub connected_at: u64, // Unix timestamp in seconds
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
    pub index: u32,       // 1-based display index
    pub kind: String,     // "cover" | "stanza" | "chorus" | "bridge" | "ending"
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
    pub active_slide_index: usize, // 0-based index into slides
    pub is_playing: bool,
    pub is_live: bool,
    pub slides: Vec<RemoteHymnSlideItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RemoteLiveState {
    pub active_mode: String, // "bible" | "hymnal" | "none"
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
```

### 7.2 Estado interno del servidor

- Mantén un `Arc<RemoteRuntime>` dentro de `ManagedRemoteServerState(pub Arc<RemoteRuntime>)`.
- Dentro de `RemoteRuntime` usa `tokio::sync::RwLock` / `tokio::sync::Mutex` (evita mantener `std::sync::Mutex` bloqueado a través de `.await`):
  - `running: RwLock<bool>`
  - `port: RwLock<u16>` (inicial `8765`)
  - `shutdown_tx: Mutex<Option<tokio::sync::oneshot::Sender<()>>>`
  - `clients: RwLock<HashMap<String, ClientConnection>>` donde `ClientConnection` guarda `info: ConnectedClientInfo` y `tx: tokio::sync::mpsc::UnboundedSender<axum::extract::ws::Message>`
  - `live_state: RwLock<RemoteLiveState>`
  - `hymn_catalog: RwLock<Vec<RemoteHymnCatalogItem>>`

### 7.3 Comportamiento de cada función clave

1. **Detección de IPs locales**:
   - Usa `local_ip_address::list_afinet_netifas()` filtrando solo direcciones IPv4 no loopback (`!ip.is_loopback()`) y no link-local (`!ip.is_link_local()`).
   - Fallback a `local_ip_address::local_ip()` si el listado falla.
   - Construye URLs `format!("http://{ip}:{port}")`.
2. **Arranque del servidor (`start_remote_server`)**:
   - Si ya está corriendo, retorna el `RemoteServerStatus` actual.
   - Valida que `port >= 1024`.
   - Hace `tokio::net::TcpListener::bind(("0.0.0.0", port)).await`. Si falla (ej. puerto ocupado), devuelve un error claro en español (`"No se pudo iniciar el servidor en el puerto {port}: {e}"`).
   - Crea el `axum::Router` con todas las rutas HTTP + `/ws` y `.with_state(ctx)`.
   - Usa `axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>())` con `.with_graceful_shutdown(...)` usando el canal `shutdown_tx`.
   - Lanza el servidor con `tauri::async_runtime::spawn(...)`.
   - Emite `remote:server-status-changed` a la ventana `main`.
3. **Detención del servidor (`stop_remote_server`)**:
   - Envía `{ type: "kicked", reason: "El servidor fue detenido por el host." }` y cierra todos los clientes en `clients`, limpia el mapa, dispara `shutdown_tx`, marca `running = false`, y emite `remote:clients-changed` y `remote:server-status-changed`.
4. **Ciclo de vida de conexión WebSocket (`handle_ws`)**:
   - Acepta la conexión con `ws.on_upgrade(...)`.
   - Separa `socket.split()` en `ws_sender` y `ws_receiver`.
   - Crea un `mpsc::unbounded_channel::<Message>()` y una tarea dedicada que reenvía mensajes del canal a `ws_sender`.
   - **Fase de registro**: Espera el primer mensaje `register`. Si recibe otro tipo antes de registrarse, responde `error` (`NOT_REGISTERED`). Si `name.trim().is_empty()`, responde `error` (`INVALID_NAME`, `"Debes ingresar un nombre para conectarte."`). Trunca el nombre a 40 caracteres.
   - Inserta en `clients`, envía `registered` con permisos por defecto y `live_state` actual, y emite `remote:clients-changed` al host.
   - **Bucle de mensajes**:
     - `ping` -> responde `pong`.
     - `bible_select_verse` / `bible_navigate_verse`:
       - Lee `permissions.can_control_bible` del cliente en `clients`.
       - Si es `false`, responde `error` (`PERMISSION_DENIED`, `"No tienes permiso del host para controlar la Biblia."`).
       - Si es `true`, emite evento Tauri `"remote:bible-command"` a la ventana `main` con el payload del comando + `client_id` + `client_name`.
     - `hymnal_select_hymn` / `hymnal_select_slide` / `hymnal_playback`:
       - Lee `permissions.can_control_hymnal` del cliente en `clients`.
       - Si es `false`, responde `error` (`PERMISSION_DENIED`, `"No tienes permiso del host para cambiar himnos."`).
       - Si es `true`, emite evento Tauri `"remote:hymnal-command"` a la ventana `main` con el payload del comando + `client_id` + `client_name`.
   - **Desconexión (cleanup)**: Al salir del bucle (cierre del cliente o expulsión), remueve `client_id` de `clients`, aborta la tarea `ws_sender`, y emite `remote:clients-changed` al host.
5. **Acceso a SQLite desde los endpoints REST de Biblia**:
   - Reutiliza `crate::bible_db::open_db` y `crate::books::get_all_books`.
   - Haz que `resolve_db_path` sea `pub(crate)` en `lib.rs` (o pásalo en el contexto del router) y ejecuta las consultas SQLite con `tokio::task::spawn_blocking` para no bloquear el runtime async de Axum.

### 7.4 Comandos Tauri a exponer en `remote_server.rs`

1. `start_remote_server(app, state, port: Option<u16>) -> Result<RemoteServerStatus, String>`
2. `stop_remote_server(app, state) -> Result<RemoteServerStatus, String>`
3. `get_remote_server_status(state) -> Result<RemoteServerStatus, String>`
4. `get_connected_clients(state) -> Result<Vec<ConnectedClientInfo>, String>`
5. `update_client_permissions(app, state, client_id: String, permissions: ClientPermissions) -> Result<Vec<ConnectedClientInfo>, String>`
   - Actualiza permisos, envía `permissions_updated` al WebSocket del cliente, emite `remote:clients-changed` al host y retorna la lista actualizada.
6. `kick_remote_client(app, state, client_id: String) -> Result<Vec<ConnectedClientInfo>, String>`
   - Envía `kicked` + `Message::Close(None)` al cliente, lo remueve del mapa, emite `remote:clients-changed` y retorna la lista actualizada.
7. `update_remote_live_state(state, payload: RemoteLiveState) -> Result<(), String>`
   - Guarda `payload` en `live_state` y hace broadcast de `{ type: "state_update", state: payload }` a todos los clientes registrados.
8. `set_remote_hymn_catalog(state, items: Vec<RemoteHymnCatalogItem>) -> Result<(), String>`
   - Guarda el catálogo ligero en memoria para `GET /api/hymns/catalog`.

---

## 8. Paso 4 — Registrar en `src-tauri/src/lib.rs`

1. Agrega `mod remote_server;` al inicio de `lib.rs`.
2. Cambia `fn resolve_db_path` a `pub(crate) fn resolve_db_path`.
3. En `run()`:
   - Registra el estado manejado: `.manage(remote_server::ManagedRemoteServerState::new())`
   - En `.on_window_event(...)`, cuando `window.label() == "main"` recibe `WindowEvent::CloseRequested`, detén el servidor remoto de forma asíncrona (`tauri::async_runtime::spawn(...)`) para liberar el puerto limpiamente.
   - Agrega los 8 comandos de `remote_server::*` a `tauri::generate_handler![...]`.

---

## 9. Paso 5 — Cliente Web Remoto (`src-tauri/assets/remote.html`)

Crea un archivo autocontenido `src-tauri/assets/remote.html` (HTML5 + CSS moderno con soporte Light/Dark automático vía `prefers-color-scheme` y toggle manual + JS vanilla limpio, sin librerías externas).

### Pantallas y comportamiento exacto del cliente

1. **Pantalla de conexión / identificación**:
   - Título: **IglesiApp — Control Remoto**.
   - `<label for="deviceName">Nombre del dispositivo</label>` + `<input id="deviceName" type="text" maxlength="40" placeholder="" required />`.
   - Pre-rellena el valor desde `localStorage.getItem("iglesiapp_remote_name")` si existe.
   - Botón **Conectar**.
   - Detecta `device_type`: `/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "mobile" : "desktop"`.
   - Al conectar, abre `new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws")` y envía `{ type: "register", name, device_type }`.

2. **Barra superior (cuando está conectado)**:
   - Muestra el nombre del dispositivo, indicador de estado (punto verde "Conectado" / ámbar "Reconectando..."), y selector de pestañas: **Biblia** y **Himnario**.
   - Botón para desconectar y cambiar de nombre.
   - Toast/banner temporal para mostrar errores (ej. `PERMISSION_DENIED`) o avisos cuando el host cambia permisos ("El host te otorgó permiso para controlar el himnario" / "El host revocó el permiso de himnario").

3. **Pestaña Biblia**:
   - **Tarjeta "En vivo en el host"**: muestra `state.bible.reference`, `state.bible.version_id` y `state.bible.text` (si existe).
   - **Indicador de permiso**: si `permissions.can_control_bible === false`, muestra badge `"Solo lectura"` y deshabilita botones de enviar/cambiar versículo.
   - **Controles de navegación rápida** (si tiene permiso): botones **Anterior** (`direction: -1`) y **Siguiente** (`direction: 1`).
   - **Buscador**:
     - `<label for="bibleSearch">Buscar cita o texto</label>` + `<input id="bibleSearch" type="search" placeholder="" />` + botón **Buscar**.
     - Al buscar: intenta parsear referencia en el cliente (ej. `Juan 3:16` o `Salmos 23:1-3` contra la lista de `/api/bible/books`); si coincide, carga ese capítulo y selecciona/resalta el versículo (y si tiene permiso, envía `bible_select_verse`). Si no es una referencia, consulta `GET /api/bible/search?version_id=...&q=...` y muestra los resultados clicables.
   - **Selectores**: Versión (`/api/bible/versions`), Libro (`/api/bible/books`) y Capítulo (`/api/bible/chapters`).
   - **Lista de versículos del capítulo** (`/api/bible/verses`):
     - Resalta el versículo actualmente activo en el host.
     - Al tocar un versículo: si `can_control_bible` es `true`, envía `{ type: "bible_select_verse", version_id, book, chapter, verse, verse_end: verse }`.

4. **Pestaña Himnario**:
   - **Banner de estado de permiso**:
     - Si `permissions.can_control_hymnal === false`: muestra badge claro `"Solo lectura — sin permiso para cambiar himnos"`.
     - Si `permissions.can_control_hymnal === true`: muestra badge verde `"Control habilitado"`.
   - **Sección "Himno actual"** (siempre visible, con o sin permiso):
     - Si `state.hymnal` es `null`: muestra `"No hay ningún himno activo en este momento."`.
     - Si hay himno activo: muestra `#<padded_number> — <title>` y `bible_reference` (si existe).
     - Muestra **todas las diapositivas/estrofas** (`state.hymnal.slides`) con su etiqueta (`Portada`, `Estrofa 1`, `Coro`, etc.) y líneas de letra completas en tipografía legible (`line-height: 1.6`).
     - Resalta visualmente la diapositiva activa (`index === state.hymnal.active_slide_index`) y hace scroll suave hacia ella cuando cambia en el host.
   - **Controles de Himnario (visibles y habilitados SOLO cuando `permissions.can_control_hymnal === true`)**:
     - Botones **Estrofa anterior** / **Estrofa siguiente**, **Reproducir / Pausar** y **Detener**.
     - Tocar cualquier diapositiva/estrofa envía `{ type: "hymnal_select_slide", slide_index }`.
     - **Buscador de himnos**: `<label for="hymnSearch">Cambiar himno (número o título)</label>` + `<input id="hymnSearch" type="search" placeholder="" />`. Filtra `/api/hymns/catalog` en memoria (por número exacto/prefijo o título normalizado sin tildes). Al tocar un himno de la lista, envía `{ type: "hymnal_select_hymn", hymn_number, auto_play: false }`.

5. **Reconexión y Expulsión**:
   - Si el socket se cierra inesperadamente (red caída), intenta reconectar automáticamente cada 3 segundos manteniendo el nombre.
   - Si recibe `{ type: "kicked", reason }`, **detiene la reconexión automática**, limpia el estado conectado y muestra pantalla con el mensaje de expulsión y botón **Volver a conectar**.

---

## 10. Paso 6 — Servicio Frontend (`src/services/remoteService.ts`)

Crea `src/services/remoteService.ts` con:
- Tipos TypeScript exactamente espejo de los structs de Rust (usa `snake_case` donde Rust serializa en `snake_case`):
  - `ClientPermissions`
  - `ConnectedClientInfo`
  - `RemoteServerStatus`
  - `RemoteBibleState`
  - `RemoteHymnSlideItem`
  - `RemoteHymnState`
  - `RemoteLiveState`
  - `RemoteHymnCatalogItem`
  - `RemoteBibleCommand` (unión discriminada: `select_verse` | `navigate_verse`)
  - `RemoteHymnalCommand` (unión discriminada: `select_hymn` | `select_slide` | `playback`)
- Funciones `invoke(...)` con guard `if (!isTauri())`:
  - `startRemoteServer(port?: number)`
  - `stopRemoteServer()`
  - `fetchRemoteServerStatus()`
  - `fetchConnectedClients()`
  - `updateClientPermissions(clientId, permissions)`
  - `kickRemoteClient(clientId)`
  - `updateRemoteLiveState(payload)`
  - `setRemoteHymnCatalog(items)`

---

## 11. Paso 7 — Pestaña "Dispositivos" en el Host (`src/components/DevicesView.tsx`)

Crea `src/components/DevicesView.tsx` siguiendo `DESIGN.md`:

### Props sugeridas
```ts
interface DevicesViewProps {
  serverStatus: RemoteServerStatus;
  clients: ConnectedClientInfo[];
  portInput: string;
  serverError: string | null;
  busyAction: boolean;
  onChangePortInput: (value: string) => void;
  onStartServer: () => void;
  onStopServer: () => void;
  onUpdatePermissions: (clientId: string, permissions: ClientPermissions) => void;
  onKickClient: (clientId: string) => void;
}
```

### Secciones de la UI (todo en español, `placeholder=""` en inputs)
1. **Encabezado y estado del servidor**:
   - Título: `"Dispositivos conectados"` + subtítulo explicando que celulares y PCs en la misma red Wi-Fi pueden conectarse para ver la Biblia y el Himnario.
   - Badge de estado: `"Servidor activo"` (emerald) o `"Servidor detenido"` (slate).
   - Campo `<label>` `"Puerto"` + `<input type="number" min={1024} max={65535} placeholder="" disabled={serverStatus.running} />`.
   - Botón principal: `"Iniciar servidor"` (`bg-primary-600`) o `"Detener servidor"` (rose/rojo).
   - Cuando está activo: muestra cada URL en `serverStatus.urls` (ej. `http://192.168.1.15:8765`) en una tarjeta limpia con botón `"Copiar enlace"` (usando `navigator.clipboard.writeText` con feedback `"Copiado"` por 2s).
   - Si hay `serverError`, muestra alerta en rojo.

2. **Lista de dispositivos conectados**:
   - Si el servidor está detenido: estado vacío `"Inicia el servidor para permitir conexiones desde celulares o computadoras."`.
   - Si está activo y `clients.length === 0`: estado vacío `"Esperando dispositivos... Abre el enlace anterior desde el navegador de un celular o PC en la misma red."`.
   - Por cada `client` en `clients`:
     - Icono `Smartphone` (si `device_type === "mobile"`) o `Monitor` (si `desktop`).
     - Nombre del dispositivo en negrita (`client.name`), IP (`client.ip`) y hora de conexión formateada (`new Date(client.connected_at * 1000).toLocaleTimeString()`).
     - **Permisos** (dos botones tipo toggle/switch accesibles con `role="switch"` y `aria-checked`):
       - `"Controlar Biblia"` — activa/desactiva `can_control_bible`.
       - `"Controlar Himnario"` — activa/desactiva `can_control_hymnal`.
     - Botón `"Expulsar"` con icono `UserX` (estilo `border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300`).

---

## 12. Paso 8 — Integración en `src/App.tsx`, `BibleViewer.tsx` y `HymnalView.tsx`

### 12.1 Cambios en `src/App.tsx`
1. Cambia `type MainTab = "bible" | "hymnal";` a `type MainTab = "bible" | "hymnal" | "devices";`.
2. En el switcher segmentado del `<header>` (junto a Biblia y Himnario), agrega el tercer botón:
   - Icono `Wifi` (de `lucide-react`) + texto `"Dispositivos"`.
   - Muestra un pequeño badge numérico cuando `connectedClients.length > 0` (y un punto verde cuando `remoteServerStatus.running`).
3. **Mantén `BibleViewer` montado** (igual que `HymnalView`):
   - Cambia `{activeView === "bible" && (<BibleViewer ... />)}` por:
     ```tsx
     <div className={activeView === "bible" ? "h-full" : "hidden"}>
       <BibleViewer
         isActive={activeView === "bible"}
         ...
       />
     </div>
     ```
   - Esto garantiza que si un celular cambia un versículo mientras el host está viendo la pestaña "Dispositivos" o "Himnario", `BibleViewer` reciba y ejecute el comando de inmediato.
4. **Catálogo de himnos para el servidor remoto**:
   - Al iniciar el servidor remoto (o al montar `App` si el servidor está activo), llama `loadHymnalManifest()`, mapea `manifest.hymns` a `{ number, padded_number: paddedNumber, title }` y envíalo con `setRemoteHymnCatalog(...)`.
5. **Escucha de eventos Tauri en `App.tsx`**:
   - `remote:clients-changed` -> actualiza `connectedClients`.
   - `remote:server-status-changed` -> actualiza `remoteServerStatus`.
   - `remote:bible-command` -> incrementa `requestId` y guarda `pendingBibleCommand` para `BibleViewer`.
   - `remote:hymnal-command` -> asegura `setHasVisitedHymnal(true)`, incrementa `requestId` y guarda `pendingHymnalCommand` para `HymnalView`.
6. **Sincronización del estado en vivo hacia Rust**:
   - Mantén `activeBibleRemoteState: RemoteBibleState | null` (reportado por `BibleViewer`) y `activeHymnRemoteState: RemoteHymnState | null` (reportado por `HymnalView`).
   - En un `useEffect`, cuando cambie `activeBibleRemoteState`, `activeHymnRemoteState` o `projectedContent`, construye `RemoteLiveState` (`active_mode` según `projectedContent?.kind` o `lastMainTab`) y llama `updateRemoteLiveState(...)` (solo si `remoteServerStatus.running`).
7. Renderiza `<DevicesView ... />` cuando `activeView === "devices"`.

### 12.2 Cambios en `src/components/BibleViewer.tsx`
1. Agrega props opcionales:
   - `isActive: boolean` — en `handleGlobalKeyDown`, añade `if (!isActive) return;` al inicio para que las flechas/atajos de Biblia no interfieran cuando el usuario está en Himnario o Dispositivos.
   - `remoteCommand?: (RemoteBibleCommand & { requestId: number }) | null`
   - `onActiveBibleStateChange?: (state: RemoteBibleState | null) => void`
2. Cuando cambia el versículo seleccionado (`highlightedRange` + `verses` + `versionId` + `bookNumber` + `chapterNumber`), notifica `onActiveBibleStateChange` con el versículo completo.
3. En un `useEffect` sobre `remoteCommand`:
   - Si `remoteCommand.action === "navigate_verse"`: llama a `navigateVerse(remoteCommand.direction)`.
   - Si `remoteCommand.action === "select_verse"`:
     - Si `remoteCommand.version_id` es distinto al actual y existe en `versions`, actualiza `versionId`.
     - Carga los versículos con `fetchChapterVerses(targetVersion, remoteCommand.book, remoteCommand.chapter)`, actualiza `bookNumber`, `chapterNumber`, `highlightedRange`, y llama a `handleSelectVerse(...)` (o `onSelectVerse(..., "navigate")` para que se proyecte automáticamente según la configuración del host).

### 12.3 Cambios en `src/components/HymnalView.tsx`
1. Agrega props opcionales:
   - `remoteCommand?: (RemoteHymnalCommand & { requestId: number }) | null`
   - `onActiveHymnStateChange?: (state: RemoteHymnState | null) => void`
2. En un `useEffect`, cada vez que cambie `selectedHymn`, `activeSlideIndex`, `isPlaying` o `isHymnLive`, notifica `onActiveHymnStateChange` con el objeto `RemoteHymnState` completo (incluyendo todas las diapositivas `selectedHymn.slides` con `index`, `kind`, `label`, `lines`, `text`).
3. En un `useEffect` sobre `remoteCommand` (esperando a que `manifest` esté cargado):
   - `select_hymn`: busca el himno en `hymnsByNumber.get(remoteCommand.hymn_number)` y llama a `loadHymnSelection(hymn, { ..., autoPlay: Boolean(remoteCommand.auto_play), projectOnLoad: projectorEnabled })` (y proyecta la diapositiva 0 si `projectorEnabled` es `true`).
   - `select_slide`: llama a `handleSelectSlide(remoteCommand.slide_index, { fromProjectClick: true })`.
   - `playback`: si `action === "toggle_play"`, dispara la función de play/pause existente; si `action === "stop"`, dispara el stop existente.

---

## 13. Plan de Ejecución Ordenado (Checklist)

Ejecuta en este orden exacto verificando compilación en cada bloque:

- [ ] **1. Cargo.toml**: Agregar las 5 dependencias Rust en `src-tauri/Cargo.toml`.
- [ ] **2. Cliente web remoto**: Crear `src-tauri/assets/remote.html` completo y autocontenido (identificación obligatoria, Biblia con búsqueda/navegación, Himnario en vivo con bloqueo de permisos, reconexión y manejo de expulsión).
- [ ] **3. Servidor Rust**: Crear `src-tauri/src/remote_server.rs` y registrarlo en `src-tauri/src/lib.rs`.
- [ ] **4. Verificación Rust**: Ejecutar `cargo check` y `cargo test` dentro de `src-tauri/`. Corregir cualquier warning/error.
- [ ] **5. Servicio TS**: Crear `src/services/remoteService.ts`.
- [ ] **6. Vista Dispositivos**: Crear `src/components/DevicesView.tsx`.
- [ ] **7. Integración React**: Actualizar `src/components/BibleViewer.tsx`, `src/components/HymnalView.tsx` y `src/App.tsx`.
- [ ] **8. Verificación Frontend**: Ejecutar `npm run build` en la raíz de `iglesiapp/`. Verificar 0 errores de TypeScript (`tsc`) y Vite.
- [ ] **9. Pruebas funcionales**: Ejecutar `npm run tauri dev` y validar los casos de prueba de la sección 14.

---

## 14. Casos de Prueba y Criterios de Aceptación

1. **Inicio de servidor y acceso LAN**:
   - Ir a pestaña **Dispositivos** -> clic en **Iniciar servidor**.
   - Debe mostrar al menos una URL `http://<IP_LAN>:8765`.
   - Abrir esa URL desde un celular en el mismo Wi-Fi (o en el navegador del PC en `http://localhost:8765`).
   - *Nota Windows*: la primera vez, Windows Firewall puede pedir permiso para redes privadas; aceptarlo.
2. **Identificación obligatoria**:
   - Intentar conectar con nombre vacío -> debe ser rechazado.
   - Ingresar `"Celular Juan"` -> conecta y aparece en la pestaña **Dispositivos** del host con nombre, IP y permisos por defecto (`Controlar Biblia: ON`, `Controlar Himnario: OFF`).
3. **Biblia desde el celular**:
   - Buscar `"Juan 3:16"` o una palabra clave desde el celular y tocar un versículo -> el host actualiza `BibleViewer` y el proyector (si está abierto).
   - Usar botones Anterior / Siguiente -> cambia el versículo en el host y se refleja en tiempo real en otros dispositivos conectados.
   - Si el host apaga **Controlar Biblia** para ese dispositivo, los controles de envío se deshabilitan y cualquier mensaje WS manual devuelve `PERMISSION_DENIED`.
4. **Himnario en solo lectura vs con permiso**:
   - Con permiso desactivado (por defecto): el celular ve el himno actual completo y resalta en vivo la estrofa que el host proyecta, pero **no** puede cambiar himno ni diapositiva (tanto UI como servidor Rust bloquean el comando).
   - El host activa **Controlar Himnario** para `"Celular Juan"` -> el celular recibe `permissions_updated` sin recargar, desbloquea el buscador de himnos y el cambio de diapositivas, y al elegir otro himno el host lo carga/proyecta.
5. **Expulsión de dispositivo**:
   - En la pestaña **Dispositivos**, clic en **Expulsar** sobre `"Celular Juan"`.
   - El dispositivo desaparece inmediatamente de la lista del host, su WebSocket se cierra, y en el celular aparece `"Has sido expulsado por el host."` sin reconectar automáticamente.
6. **Cierre limpio**:
   - Al detener el servidor o cerrar la aplicación desktop, todos los clientes se desconectan y el puerto se libera.
