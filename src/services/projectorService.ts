import { convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";
import type { HymnalProjectorStyle, LyricSlideKind } from "./hymnalService";

export type { LyricSlideKind };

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
  text_align?: "left" | "center" | "right" | "justify";
  background_image: string | null;
  background_video?: string | null;
  bg_video_loop?: boolean;
  bg_video_fade?: boolean;
  bg_blur: number;
  bg_brightness: number;
  bg_contrast: number;
  bg_saturate: number;
  bg_overlay_opacity: number;
  show_verse_reference?: boolean;
  show_verse_version?: boolean;
  verse_meta_position?: "top" | "bottom";
  verse_meta_font_size?: number;
}

export function hymnalStyleToProjectorStyle(
  style: HymnalProjectorStyle,
  isCover = false
): ProjectorStyle {
  return {
    background_color: style.backgroundColor,
    text_color: style.textColor,
    font_family: style.fontFamily,
    text_align:
      isCover && !style.alignCover ? "center" : style.textAlign,
    background_image: style.backgroundImage,
    background_video: style.backgroundVideo,
    bg_video_loop: style.bgVideoLoop,
    bg_video_fade: style.bgVideoFade,
    bg_blur: style.bgBlur,
    bg_brightness: style.bgBrightness,
    bg_contrast: style.bgContrast,
    bg_saturate: style.bgSaturate,
    bg_overlay_opacity: style.bgOverlayOpacity,
  };
}

export interface ProjectedVerse {
  reference: string;
  version_id: string;
  text: string;
}

export interface ProjectedHymnSlide {
  hymn_number: number;
  padded_number: string;
  title: string;
  bible_reference?: string | null;
  slide_index: number;
  slide_count: number;
  kind: LyricSlideKind;
  label: string;
  lines: string[];
  text: string;
  image_file?: string | null;
  use_slide_image?: boolean | null;
  media_revision?: number | null;
  style?: ProjectorStyle | null;
  show_footer_title?: boolean | null;
  footer_font_size?: number | null;
  show_hymn_number?: boolean | null;
  show_current_stanza?: boolean | null;
  slide_fade_transition?: boolean | null;
}

export interface ProjectorState {
  verse: ProjectedVerse | null;
  hymn_slide?: ProjectedHymnSlide | null;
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

export function setProjectorVisibility(
  visible: boolean,
  monitorIndex?: number
): Promise<void> {
  return invoke<void>("set_projector_visibility", { visible, monitorIndex });
}

export function updateProjectorState(payload: ProjectorState): Promise<void> {
  return invoke<void>("update_projector_state", { payload });
}

export function fetchProjectorState(): Promise<ProjectorState> {
  return invoke<ProjectorState>("get_projector_state");
}

export function saveProjectorBackgroundImage(filePath: string): Promise<string> {
  return invoke<string>("save_projector_background_image", { filePath });
}

export function saveProjectorBackgroundDataUrl(dataUrl: string): Promise<void> {
  return invoke<void>("save_projector_background_data_url", { dataUrl });
}

export function loadProjectorBackgroundImage(): Promise<string | null> {
  return invoke<string | null>("load_projector_background_image");
}

export function clearProjectorBackgroundImage(): Promise<void> {
  return invoke<void>("clear_projector_background_image");
}

export function registerBackgroundVideo(filePath: string): Promise<string> {
  return invoke<string>("register_background_video", { filePath });
}

export function resolveBackgroundVideoUrl(
  videoId: string | null | undefined
): string | null {
  const trimmed = videoId?.trim();
  if (!trimmed || !isTauri()) return null;
  if (
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    trimmed.includes("\0") ||
    trimmed.includes(":")
  ) {
    return null;
  }
  return convertFileSrc(trimmed, "bgmedia");
}

export function writeTextFile(filePath: string, content: string): Promise<void> {
  return invoke<void>("write_text_file", { filePath, content });
}

export function readTextFile(filePath: string): Promise<string> {
  return invoke<string>("read_text_file", { filePath });
}
