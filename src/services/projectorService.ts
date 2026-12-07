import { invoke } from "@tauri-apps/api/core";

export interface MonitorInfo {
  index: number;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  scale_factor: number;
  is_primary: boolean;
}

export interface ProjectorStyle {
  background_color: string;
  text_color: string;
  font_family: string;
}

export interface ProjectedVerse {
  reference: string;
  version_id: string;
  text: string;
}

export interface ProjectorState {
  verse: ProjectedVerse | null;
  style: ProjectorStyle;
  is_blanked: boolean;
}

export function fetchAvailableMonitors(): Promise<MonitorInfo[]> {
  return invoke<MonitorInfo[]>("get_available_monitors");
}

export function openProjectorWindow(monitorIndex: number): Promise<void> {
  return invoke<void>("open_projector_window", { monitorIndex });
}

export function closeProjectorWindow(): Promise<void> {
  return invoke<void>("close_projector_window");
}

export function setProjectorVisibility(visible: boolean): Promise<void> {
  return invoke<void>("set_projector_visibility", { visible });
}

export function updateProjectorState(payload: ProjectorState): Promise<void> {
  return invoke<void>("update_projector_state", { payload });
}

export function fetchProjectorState(): Promise<ProjectorState> {
  return invoke<ProjectorState>("get_projector_state");
}
