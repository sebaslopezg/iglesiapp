import { invoke, isTauri } from "@tauri-apps/api/core";

export interface ClientPermissions {
  can_control_bible: boolean;
  can_control_hymnal: boolean;
}

export interface ConnectedClientInfo {
  id: string;
  name: string;
  device_type: "mobile" | "desktop" | "unknown" | string;
  ip: string;
  connected_at: number;
  permissions: ClientPermissions;
}

export interface RemoteServerStatus {
  running: boolean;
  port: number;
  urls: string[];
  client_count: number;
}

export interface RemoteBibleState {
  version_id: string;
  book: number;
  book_name: string;
  chapter: number;
  verse_start: number;
  verse_end: number;
  reference: string;
  text: string;
}

export interface RemoteHymnSlideItem {
  index: number;
  kind: string;
  label: string;
  lines: string[];
  text: string;
}

export interface RemoteHymnState {
  number: number;
  padded_number: string;
  title: string;
  bible_reference: string | null;
  active_slide_index: number;
  is_playing: boolean;
  is_live: boolean;
  slides: RemoteHymnSlideItem[];
}

export interface RemoteLiveState {
  active_mode: "bible" | "hymnal" | "none";
  bible: RemoteBibleState | null;
  hymnal: RemoteHymnState | null;
}

export interface RemoteHymnCatalogItem {
  number: number;
  padded_number: string;
  title: string;
}

export type RemoteBibleCommand =
  | {
      action: "select_verse";
      version_id: string;
      book: number;
      chapter: number;
      verse: number;
      verse_end: number;
      client_id: string;
      client_name: string;
    }
  | {
      action: "navigate_verse";
      direction: -1 | 1;
      client_id: string;
      client_name: string;
    };

export type RemoteHymnalCommand =
  | {
      action: "select_hymn";
      hymn_number: number;
      auto_play: boolean;
      client_id: string;
      client_name: string;
    }
  | {
      action: "select_slide";
      slide_index: number;
      client_id: string;
      client_name: string;
    }
  | {
      action: "playback";
      playback_action: "toggle_play" | "stop";
      client_id: string;
      client_name: string;
    };

const DEFAULT_STATUS: RemoteServerStatus = {
  running: false,
  port: 8765,
  urls: [],
  client_count: 0,
};

export async function startRemoteServer(
  port?: number
): Promise<RemoteServerStatus> {
  if (!isTauri()) return DEFAULT_STATUS;
  return invoke<RemoteServerStatus>("start_remote_server", { port });
}

export async function stopRemoteServer(): Promise<RemoteServerStatus> {
  if (!isTauri()) return DEFAULT_STATUS;
  return invoke<RemoteServerStatus>("stop_remote_server");
}

export async function fetchRemoteServerStatus(): Promise<RemoteServerStatus> {
  if (!isTauri()) return DEFAULT_STATUS;
  return invoke<RemoteServerStatus>("get_remote_server_status");
}

export async function fetchConnectedClients(): Promise<ConnectedClientInfo[]> {
  if (!isTauri()) return [];
  return invoke<ConnectedClientInfo[]>("get_connected_clients");
}

export async function updateClientPermissions(
  clientId: string,
  permissions: ClientPermissions
): Promise<ConnectedClientInfo[]> {
  if (!isTauri()) return [];
  return invoke<ConnectedClientInfo[]>("update_client_permissions", {
    clientId,
    permissions,
  });
}

export async function kickRemoteClient(
  clientId: string
): Promise<ConnectedClientInfo[]> {
  if (!isTauri()) return [];
  return invoke<ConnectedClientInfo[]>("kick_remote_client", { clientId });
}

export async function updateRemoteLiveState(
  payload: RemoteLiveState
): Promise<void> {
  if (!isTauri()) return;
  return invoke<void>("update_remote_live_state", { payload });
}

export async function setRemoteHymnCatalog(
  items: RemoteHymnCatalogItem[]
): Promise<void> {
  if (!isTauri()) return;
  return invoke<void>("set_remote_hymn_catalog", { items });
}
