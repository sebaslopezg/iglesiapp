import { useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Download,
  FileDown,
  FileUp,
  FolderOpen,
  Image,
  Keyboard,
  Monitor,
  Moon,
  Music,
  Palette,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Sun,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  TextAlignStart,
  Trash2,
  Video,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  PROJECTOR_BACKGROUND_PRESETS,
  PROJECTOR_FONT_OPTIONS,
} from "../constants/projector";
import { PRIMARY_COLOR_OPTIONS, PrimaryColorId } from "../constants/themes";
import {
  fetchInstalledVersions,
  VersionInfo,
} from "../services/bibleService";
import {
  applyHymnalTheme,
  clearHymnalAudioFolder,
  createClientId,
  fetchHymnalAudioFolders,
  HymnalAudioFoldersStatus,
  HymnalConfig,
  HymnalMediaFolderType,
  HymnalProjectorStyle,
  HymnalTheme,
  HymnInfoVisibility,
  normalizeHymnalProjectorStyle,
  readImageAsDataUrl,
  setHymnalAudioFolder,
} from "../services/hymnalService";

const STYLE_FADE_MS = 350;

function projectorStyleKey(style: HymnalProjectorStyle): string {
  return JSON.stringify({
    backgroundColor: style.backgroundColor,
    textColor: style.textColor,
    fontFamily: style.fontFamily,
    backgroundImage: style.backgroundImage ?? null,
    backgroundVideo: style.backgroundVideo ?? null,
    bgVideoLoop: style.bgVideoLoop,
    bgVideoFade: style.bgVideoFade,
    bgBlur: style.bgBlur,
    bgBrightness: style.bgBrightness,
    bgContrast: style.bgContrast,
    bgSaturate: style.bgSaturate,
    bgOverlayOpacity: style.bgOverlayOpacity,
  });
}
import {
  fetchAvailableMonitors,
  MonitorInfo,
  registerBackgroundVideo,
  resolveBackgroundVideoUrl,
} from "../services/projectorService";
import {
  DEFAULT_SHORTCUTS_CONFIG,
  eventToShortcutString,
  formatShortcutLabel,
  ShortcutsConfig,
} from "../utils/shortcuts";
import { BackgroundVideoLayer } from "./BackgroundVideoLayer";
import { CustomSelect } from "./CustomSelect";

export type ProjectionTriggerMode = "click" | "manual";

export interface ProjectorConfig {
  enabled: boolean;
  monitorIndex: number;
  backgroundColor: string;
  textColor: string;
  fontFamily: string;
  projectionMode: ProjectionTriggerMode;
  autoProjectOnNavigate: boolean;
  backgroundVideo: string | null;
  bgVideoLoop: boolean;
  bgVideoFade: boolean;
  bgBlur: number;
  bgBrightness: number;
  bgContrast: number;
  bgSaturate: number;
  bgOverlayOpacity: number;
  showVerseReference: boolean;
  showVerseVersion: boolean;
  verseMetaPosition: "top" | "bottom";
  verseMetaFontSize: number;
  activeThemeId?: string | null;
}

export type SettingsSection =
  | "appearance"
  | "projector"
  | "bible"
  | "hymnal"
  | "shortcuts"
  | "system";

type CapturingShortcutField =
  | "prevVerseShortcut"
  | "nextVerseShortcut"
  | "showVerseShortcut"
  | null;

interface SettingsPageProps {
  onBack: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  primaryColor: PrimaryColorId;
  onChangePrimaryColor: (color: PrimaryColorId) => void;
  projectorConfig: ProjectorConfig;
  onChangeProjectorConfig: (next: ProjectorConfig) => void;
  projectorBackgroundImage: string | null;
  onApplyBackgroundImageDataUrl: (
    dataUrl: string | null
  ) => Promise<void> | void;
  onPickBackgroundImage: () => Promise<void> | void;
  onClearBackgroundImage: () => Promise<void> | void;
  onPickBackgroundVideo: () => Promise<void> | void;
  onClearBackgroundVideo: () => Promise<void> | void;
  hymnalConfig: HymnalConfig;
  onChangeHymnalConfig: (next: HymnalConfig) => void;
  initialSection?: SettingsSection;
  onHymnalAudioFoldersChanged?: () => void;
  shortcutsConfig: ShortcutsConfig;
  onChangeShortcutsConfig: (next: ShortcutsConfig) => void;
  defaultBibleVersionId: string;
  onChangeDefaultBibleVersionId: (versionId: string) => void;
  versionsRefreshKey: number;
  onOpenVersions: () => void;
  onOpenUpdates: () => void;
  onExportConfig: () => Promise<string | null>;
  onImportConfig: () => Promise<string | null>;
  onExportHymnalConfig: () => Promise<string | null>;
  onImportHymnalConfig: () => Promise<string | null>;
}

interface ProjectorStyleFieldsProps {
  idPrefix: string;
  styleValue: HymnalProjectorStyle;
  onChange: (
    patch: Partial<
      Omit<HymnalProjectorStyle, "backgroundImage" | "backgroundVideo">
    >
  ) => void;
  onPickBackgroundImage: () => Promise<void> | void;
  onClearBackgroundImage: () => Promise<void> | void;
  onPickBackgroundVideo: () => Promise<void> | void;
  onClearBackgroundVideo: () => Promise<void> | void;
  mediaError?: string | null;
  showTextAlign?: boolean;
}

function ProjectorStyleFields({
  idPrefix,
  styleValue,
  onChange,
  onPickBackgroundImage,
  onClearBackgroundImage,
  onPickBackgroundVideo,
  onClearBackgroundVideo,
  mediaError,
  showTextAlign = false,
}: ProjectorStyleFieldsProps) {
  const hasImage = Boolean(styleValue.backgroundImage);
  const hasVideo = Boolean(styleValue.backgroundVideo);
  const hasMedia = hasImage || hasVideo;
  const textAlignOptions: {
    value: HymnalProjectorStyle["textAlign"];
    label: string;
    Icon: LucideIcon;
  }[] = [
    { value: "left", label: "Izquierda", Icon: TextAlignStart },
    { value: "center", label: "Centro", Icon: TextAlignCenter },
    { value: "right", label: "Derecha", Icon: TextAlignEnd },
    { value: "justify", label: "Justificado", Icon: TextAlignJustify },
  ];
  const alignCover = styleValue.alignCover;

  return (
    <div className="space-y-5">
      <div>
        <label
          htmlFor={`${idPrefix}-font-select`}
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
        >
          Tipo de letra
        </label>
        <CustomSelect
          id={`${idPrefix}-font-select`}
          value={styleValue.fontFamily}
          options={PROJECTOR_FONT_OPTIONS.map((font) => ({
            value: font.cssFamily,
            label: font.label,
          }))}
          onChange={(fontFamily) => onChange({ fontFamily })}
          ariaLabel="Tipo de letra"
        />
      </div>

      {showTextAlign && (
        <div>
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Alineación del texto
          </span>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {textAlignOptions.map(({ value, label, Icon }) => {
                const isSelected = styleValue.textAlign === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => onChange({ textAlign: value })}
                    title={label}
                    aria-label={label}
                    aria-pressed={isSelected}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                      isSelected
                        ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span
                id={`${idPrefix}-align-cover-label`}
                className="text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Alinear portada
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={alignCover}
                aria-labelledby={`${idPrefix}-align-cover-label`}
                onClick={() => onChange({ alignCover: !alignCover })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  alignCover
                    ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    alignCover ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      )}

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Fondo y color de letra
        </span>
        <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {PROJECTOR_BACKGROUND_PRESETS.map((preset) => {
            const isSelected =
              styleValue.backgroundColor.toLowerCase() ===
                preset.backgroundColor.toLowerCase() &&
              styleValue.textColor.toLowerCase() ===
                preset.textColor.toLowerCase();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onChange({
                    backgroundColor: preset.backgroundColor,
                    textColor: preset.textColor,
                  })
                }
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  isSelected
                    ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                <span
                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-slate-400/50 text-[10px] font-bold"
                  style={{
                    backgroundColor: preset.backgroundColor,
                    color: preset.textColor,
                  }}
                >
                  A
                </span>
                <span className="truncate">{preset.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            <span>Color de fondo</span>
            <input
              type="color"
              value={styleValue.backgroundColor}
              onChange={(e) => onChange({ backgroundColor: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
            />
          </label>
          <label className="flex items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
            <span>Color de letra</span>
            <input
              type="color"
              value={styleValue.textColor}
              onChange={(e) => onChange({ textColor: e.target.value })}
              className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
            />
          </label>
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Imagen o video de fondo
        </span>
        {mediaError && (
          <p className="mb-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
            {mediaError}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onPickBackgroundImage}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
              hasImage
                ? "border-primary-500 bg-primary-50 text-primary-700 hover:bg-primary-100 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
                : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Image className="h-4 w-4" />
            {hasImage ? "Cambiar imagen" : "Elegir imagen"}
          </button>

          <button
            type="button"
            onClick={onPickBackgroundVideo}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors ${
              hasVideo
                ? "border-primary-500 bg-primary-50 text-primary-700 hover:bg-primary-100 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/70"
                : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Video className="h-4 w-4" />
            {hasVideo ? "Cambiar video" : "Elegir video"}
          </button>

          {hasMedia && (
            <button
              type="button"
              onClick={() => {
                if (hasImage) void onClearBackgroundImage();
                if (hasVideo) void onClearBackgroundVideo();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/70"
            >
              <Trash2 className="h-4 w-4" />
              Quitar
            </button>
          )}
        </div>

        {hasVideo && (
          <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Repetir video en bucle
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Reinicia el video automáticamente al terminar
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={styleValue.bgVideoLoop}
                onClick={() =>
                  onChange({ bgVideoLoop: !styleValue.bgVideoLoop })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  styleValue.bgVideoLoop
                    ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    styleValue.bgVideoLoop ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-3 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Transición suave (fade out / fade in) al repetir
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Desvanece el video suavemente antes y después de cada bucle
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={styleValue.bgVideoFade}
                onClick={() =>
                  onChange({ bgVideoFade: !styleValue.bgVideoFade })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  styleValue.bgVideoFade
                    ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    styleValue.bgVideoFade ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {hasMedia && (
          <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Filtros de fondo
              </span>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    bgBlur: 0,
                    bgBrightness: 100,
                    bgContrast: 100,
                    bgSaturate: 100,
                    bgOverlayOpacity: 35,
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-primary-600 dark:text-slate-400 dark:hover:text-primary-400"
              >
                <RotateCcw className="h-3 w-3" />
                Restablecer
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Desenfoque (Blur)</span>
                  <span>{styleValue.bgBlur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={styleValue.bgBlur}
                  onChange={(e) => onChange({ bgBlur: Number(e.target.value) })}
                  className="w-full cursor-pointer accent-primary-600 dark:accent-primary-400"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Brillo</span>
                  <span>{styleValue.bgBrightness}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={160}
                  step={5}
                  value={styleValue.bgBrightness}
                  onChange={(e) =>
                    onChange({ bgBrightness: Number(e.target.value) })
                  }
                  className="w-full cursor-pointer accent-primary-600 dark:accent-primary-400"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Contraste</span>
                  <span>{styleValue.bgContrast}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={160}
                  step={5}
                  value={styleValue.bgContrast}
                  onChange={(e) =>
                    onChange({ bgContrast: Number(e.target.value) })
                  }
                  className="w-full cursor-pointer accent-primary-600 dark:accent-primary-400"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Saturación</span>
                  <span>{styleValue.bgSaturate}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={200}
                  step={5}
                  value={styleValue.bgSaturate}
                  onChange={(e) =>
                    onChange({ bgSaturate: Number(e.target.value) })
                  }
                  className="w-full cursor-pointer accent-primary-600 dark:accent-primary-400"
                />
              </label>

              <label className="block sm:col-span-2">
                <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span>Oscurecimiento</span>
                  <span>{styleValue.bgOverlayOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={85}
                  step={5}
                  value={styleValue.bgOverlayOpacity}
                  onChange={(e) =>
                    onChange({ bgOverlayOpacity: Number(e.target.value) })
                  }
                  className="w-full cursor-pointer accent-primary-600 dark:accent-primary-400"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface SavedThemesSectionProps {
  inputId: string;
  themes: HymnalTheme[];
  activeThemeId: string | null | undefined;
  editingThemeId: string | null;
  editingName: string;
  onChangeEditingName: (value: string) => void;
  draftName: string;
  onChangeDraftName: (value: string) => void;
  onApplyTheme: (theme: HymnalTheme) => void;
  onStartEditTheme: (theme: HymnalTheme) => void;
  onSaveEditTheme: () => void;
  onCancelEditTheme: () => void;
  onSaveTheme: () => void;
  onDeleteTheme: (themeId: string) => void;
}

function SavedThemesSection({
  inputId,
  themes,
  activeThemeId,
  editingThemeId,
  editingName,
  onChangeEditingName,
  draftName,
  onChangeDraftName,
  onApplyTheme,
  onStartEditTheme,
  onSaveEditTheme,
  onCancelEditTheme,
  onSaveTheme,
  onDeleteTheme,
}: SavedThemesSectionProps) {
  const editingTheme =
    themes.find((theme) => theme.id === editingThemeId) ?? null;

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Temas guardados
        </span>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {themes.length} {themes.length === 1 ? "tema" : "temas"}
        </span>
      </div>

      {themes.length > 0 && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Haz clic en un tema para aplicarlo o en el lápiz para editar su
          nombre y estilo.
        </p>
      )}

      {editingTheme && (
        <div className="space-y-2.5 rounded-xl border border-primary-300 bg-primary-50 p-3.5 dark:border-primary-800 dark:bg-primary-950/50">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-primary-800 dark:text-primary-200">
              <Pencil className="h-3.5 w-3.5" />
              Editando tema
            </span>
            <button
              type="button"
              onClick={onCancelEditTheme}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-900/60 dark:hover:text-slate-100"
            >
              <X className="h-3 w-3" />
              Cancelar
            </button>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="min-w-0 flex-1">
              <span className="sr-only">Nombre del tema</span>
              <input
                type="text"
                aria-label="Nombre del tema"
                value={editingName}
                onChange={(e) => onChangeEditingName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    onSaveEditTheme();
                  }
                  if (e.key === "Escape") {
                    e.preventDefault();
                    onCancelEditTheme();
                  }
                }}
                placeholder=""
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-primary-400"
              />
            </label>
            <button
              type="button"
              disabled={!editingName.trim()}
              onClick={onSaveEditTheme}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
            >
              <Check className="h-3.5 w-3.5" />
              Guardar cambios
            </button>
          </div>

          <p className="text-[11px] text-primary-800/80 dark:text-primary-200/80">
            Ajusta los colores, la letra o el fondo más abajo y guarda para
            actualizar este tema.
          </p>
        </div>
      )}

      {themes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-3.5 py-3 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          Aún no tienes temas guardados. Ajusta los colores, letra o fondo abajo
          y guárdalo con un nombre para usarlo en Biblia e Himnario.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {themes.map((theme) => {
            const isActiveTheme = activeThemeId === theme.id;
            const isEditingTheme = editingThemeId === theme.id;
            return (
              <div
                key={theme.id}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors ${
                  isEditingTheme
                    ? "border-primary-500 bg-primary-50 text-primary-800 ring-2 ring-primary-500/20 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-200"
                    : isActiveTheme
                      ? "border-primary-500 bg-primary-50 text-primary-800 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-200"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800/80"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onApplyTheme(theme)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span
                    className="relative flex h-8 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-300/80 text-xs font-bold dark:border-slate-700"
                    style={{
                      backgroundColor: theme.style.backgroundColor,
                      color: theme.style.textColor,
                      fontFamily: theme.style.fontFamily,
                    }}
                  >
                    {theme.style.backgroundImage ? (
                      <img
                        src={theme.style.backgroundImage}
                        alt=""
                        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-75"
                      />
                    ) : theme.style.backgroundVideo ? (
                      <Video
                        aria-hidden="true"
                        className="pointer-events-none absolute right-0.5 bottom-0.5 h-3 w-3 opacity-80"
                      />
                    ) : null}
                    <span className="relative z-10">Aa</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">
                      {theme.name}
                    </span>
                    <span className="block text-[10px] opacity-75">
                      {isEditingTheme
                        ? "En edición"
                        : isActiveTheme
                          ? "Tema activo"
                          : "Clic para aplicar"}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onStartEditTheme(theme)}
                  aria-label={`Editar tema ${theme.name}`}
                  title="Editar tema"
                  className={`rounded-lg p-1.5 transition-colors ${
                    isEditingTheme
                      ? "bg-primary-100 text-primary-700 dark:bg-primary-900/60 dark:text-primary-300"
                      : "text-slate-400 hover:bg-primary-100 hover:text-primary-600 dark:hover:bg-primary-950 dark:hover:text-primary-400"
                  }`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteTheme(theme.id)}
                  aria-label={`Eliminar tema ${theme.name}`}
                  title="Eliminar tema"
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {!editingTheme && (
        <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            Guardar configuración actual como tema nuevo
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id={inputId}
              type="text"
              aria-label="Nombre del tema"
              value={draftName}
              onChange={(e) => onChangeDraftName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onSaveTheme();
                }
              }}
              placeholder=""
              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-primary-400"
            />
            <button
              type="button"
              disabled={!draftName.trim()}
              onClick={onSaveTheme}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
            >
              <Save className="h-3.5 w-3.5" />
              Guardar tema
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface HymnVisibilityRowProps {
  idPrefix: string;
  title: string;
  description: string;
  visibility: HymnInfoVisibility;
  onChange: (next: HymnInfoVisibility) => void;
}

function HymnVisibilityRow({
  idPrefix,
  title,
  description,
  visibility,
  onChange,
}: HymnVisibilityRowProps) {
  const scopes: Array<{ key: keyof HymnInfoVisibility; label: string }> = [
    { key: "cover", label: "Portada" },
    { key: "stanzas", label: "Estrofas" },
  ];

  return (
    <div className="space-y-2 border-t border-slate-200 pt-5 dark:border-slate-800">
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {title}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {description}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {scopes.map((scope) => {
          const isEnabled = visibility[scope.key];
          return (
            <button
              key={scope.key}
              id={`${idPrefix}-${scope.key}`}
              type="button"
              role="switch"
              aria-checked={isEnabled}
              onClick={() =>
                onChange({ ...visibility, [scope.key]: !isEnabled })
              }
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isEnabled
                  ? "border-primary-600 bg-primary-50 text-primary-700 hover:bg-primary-100 dark:border-primary-500 dark:bg-primary-950/60 dark:text-primary-300 dark:hover:bg-primary-900/50"
                  : "border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  isEnabled
                    ? "bg-primary-600 dark:bg-primary-500"
                    : "bg-slate-300 dark:bg-slate-700"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                    isEnabled ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
              {scope.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SettingsPage({
  onBack,
  isDarkMode,
  onToggleDarkMode,
  primaryColor,
  onChangePrimaryColor,
  projectorConfig,
  onChangeProjectorConfig,
  projectorBackgroundImage,
  onApplyBackgroundImageDataUrl,
  onPickBackgroundImage,
  onClearBackgroundImage,
  onPickBackgroundVideo,
  onClearBackgroundVideo,
  hymnalConfig,
  onChangeHymnalConfig,
  initialSection,
  onHymnalAudioFoldersChanged,
  shortcutsConfig,
  onChangeShortcutsConfig,
  defaultBibleVersionId,
  onChangeDefaultBibleVersionId,
  versionsRefreshKey,
  onOpenVersions,
  onOpenUpdates,
  onExportConfig,
  onImportConfig,
  onExportHymnalConfig,
  onImportHymnalConfig,
}: SettingsPageProps) {
  const [activeSection, setActiveSection] = useState<SettingsSection>(
    initialSection ?? "appearance"
  );
  const [capturingField, setCapturingField] =
    useState<CapturingShortcutField>(null);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [loadingMonitors, setLoadingMonitors] = useState(false);
  const [installedVersions, setInstalledVersions] = useState<VersionInfo[]>([]);
  const [audioFolders, setAudioFolders] =
    useState<HymnalAudioFoldersStatus | null>(null);
  const [loadingAudioFolders, setLoadingAudioFolders] = useState(false);
  const [audioFolderError, setAudioFolderError] = useState<string | null>(null);
  const [themeNameDraft, setThemeNameDraft] = useState("");
  const [bibleThemeNameDraft, setBibleThemeNameDraft] = useState("");
  const [hymnalEditingThemeId, setHymnalEditingThemeId] = useState<
    string | null
  >(null);
  const [hymnalEditingThemeName, setHymnalEditingThemeName] = useState("");
  const [bibleEditingThemeId, setBibleEditingThemeId] = useState<string | null>(
    null
  );
  const [bibleEditingThemeName, setBibleEditingThemeName] = useState("");
  const hymnalEditSnapshotRef = useRef<{
    projectorStyle: HymnalProjectorStyle;
    activeThemeId: string | null;
  } | null>(null);
  const bibleEditSnapshotRef = useRef<{
    config: ProjectorConfig;
    backgroundImage: string | null;
  } | null>(null);
  const [hymnalPreviewMode, setHymnalPreviewMode] = useState<
    "stanza" | "cover"
  >("stanza");
  const [bibleMediaError, setBibleMediaError] = useState<string | null>(null);
  const [hymnalMediaError, setHymnalMediaError] = useState<string | null>(null);
  const [hymnalBackupMessage, setHymnalBackupMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [backupMessage, setBackupMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [hymnalPreviewFadeFrom, setHymnalPreviewFadeFrom] =
    useState<HymnalProjectorStyle | null>(null);
  const [hymnalPreviewFadeOpacity, setHymnalPreviewFadeOpacity] = useState(0);
  const hymnalPreviewFadeTimerRef = useRef<number | null>(null);
  const hymnalPreviewFadeRafRef = useRef<number | null>(null);
  const lastHymnalPreviewStyleKeyRef = useRef<string | null>(null);
  const lastHymnalPreviewStyleRef = useRef<HymnalProjectorStyle | null>(null);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  useEffect(() => {
    if (
      bibleEditingThemeId &&
      !hymnalConfig.savedThemes.some((theme) => theme.id === bibleEditingThemeId)
    ) {
      bibleEditSnapshotRef.current = null;
      setBibleEditingThemeId(null);
      setBibleEditingThemeName("");
    }
    if (
      hymnalEditingThemeId &&
      !hymnalConfig.savedThemes.some(
        (theme) => theme.id === hymnalEditingThemeId
      )
    ) {
      hymnalEditSnapshotRef.current = null;
      setHymnalEditingThemeId(null);
      setHymnalEditingThemeName("");
    }
  }, [
    bibleEditingThemeId,
    hymnalEditingThemeId,
    hymnalConfig.savedThemes,
  ]);

  useEffect(() => {
    let active = true;
    fetchHymnalAudioFolders()
      .then((status) => {
        if (active) setAudioFolders(status);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (hymnalPreviewFadeTimerRef.current !== null) {
        window.clearTimeout(hymnalPreviewFadeTimerRef.current);
      }
      if (hymnalPreviewFadeRafRef.current !== null) {
        cancelAnimationFrame(hymnalPreviewFadeRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const nextStyle = hymnalConfig.projectorStyle;
    const nextKey = projectorStyleKey(nextStyle);
    const prevKey = lastHymnalPreviewStyleKeyRef.current;
    const prevStyle = lastHymnalPreviewStyleRef.current;

    lastHymnalPreviewStyleKeyRef.current = nextKey;
    lastHymnalPreviewStyleRef.current = nextStyle;

    if (prevKey === null || prevStyle === null || prevKey === nextKey) return;

    if (hymnalPreviewFadeTimerRef.current !== null) {
      window.clearTimeout(hymnalPreviewFadeTimerRef.current);
      hymnalPreviewFadeTimerRef.current = null;
    }
    if (hymnalPreviewFadeRafRef.current !== null) {
      cancelAnimationFrame(hymnalPreviewFadeRafRef.current);
      hymnalPreviewFadeRafRef.current = null;
    }

    setHymnalPreviewFadeFrom(prevStyle);
    setHymnalPreviewFadeOpacity(1);

    hymnalPreviewFadeRafRef.current = requestAnimationFrame(() => {
      hymnalPreviewFadeRafRef.current = requestAnimationFrame(() => {
        hymnalPreviewFadeRafRef.current = null;
        setHymnalPreviewFadeOpacity(0);
      });
    });

    hymnalPreviewFadeTimerRef.current = window.setTimeout(() => {
      hymnalPreviewFadeTimerRef.current = null;
      setHymnalPreviewFadeFrom(null);
      setHymnalPreviewFadeOpacity(0);
    }, STYLE_FADE_MS + 30);
  }, [hymnalConfig.projectorStyle]);

  async function loadMonitors() {
    setLoadingMonitors(true);
    try {
      const list = await fetchAvailableMonitors();
      setMonitors(list);
    } catch {
      setMonitors([]);
    } finally {
      setLoadingMonitors(false);
    }
  }

  useEffect(() => {
    loadMonitors();
  }, []);

  useEffect(() => {
    fetchInstalledVersions()
      .then((list) => setInstalledVersions(list))
      .catch(() => setInstalledVersions([]));
  }, [versionsRefreshKey]);

  useEffect(() => {
    if (!capturingField) return;

    function handleCaptureKey(event: KeyboardEvent) {
      event.preventDefault();
      event.stopPropagation();

      if (event.key === "Escape") {
        setCapturingField(null);
        return;
      }

      const shortcut = eventToShortcutString(event);
      if (!shortcut) return;

      onChangeShortcutsConfig({
        ...shortcutsConfig,
        [capturingField!]: shortcut,
      });
      setCapturingField(null);
    }

    window.addEventListener("keydown", handleCaptureKey, true);
    return () => window.removeEventListener("keydown", handleCaptureKey, true);
  }, [capturingField, shortcutsConfig, onChangeShortcutsConfig]);

  async function handlePickAudioFolder(folderType: HymnalMediaFolderType) {
    setAudioFolderError(null);
    setLoadingAudioFolders(true);
    const dialogTitles: Record<HymnalMediaFolderType, string> = {
      sung: "Seleccionar carpeta de audios cantados",
      instrumental: "Seleccionar carpeta de audios instrumentales",
      slides: "Seleccionar carpeta de imágenes de diapositivas (Letra)",
    };
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: dialogTitles[folderType],
      });
      if (typeof selected !== "string") return;
      const updated = await setHymnalAudioFolder(folderType, selected);
      setAudioFolders(updated);
      onHymnalAudioFoldersChanged?.();
    } catch (err) {
      setAudioFolderError(String(err));
    } finally {
      setLoadingAudioFolders(false);
    }
  }

  async function handleClearAudioFolder(folderType: HymnalMediaFolderType) {
    setAudioFolderError(null);
    setLoadingAudioFolders(true);
    try {
      const updated = await clearHymnalAudioFolder(folderType);
      setAudioFolders(updated);
      onHymnalAudioFoldersChanged?.();
    } catch (err) {
      setAudioFolderError(String(err));
    } finally {
      setLoadingAudioFolders(false);
    }
  }

  async function handleExportClick() {
    setBackupMessage(null);
    try {
      const result = await onExportConfig();
      if (result) {
        setBackupMessage({ type: "success", text: result });
      }
    } catch (err) {
      setBackupMessage({ type: "error", text: String(err) });
    }
  }

  async function handleImportClick() {
    setBackupMessage(null);
    try {
      const result = await onImportConfig();
      if (result) {
        setBackupMessage({ type: "success", text: result });
      }
    } catch (err) {
      setBackupMessage({ type: "error", text: String(err) });
    }
  }

  function handleUpdateHymnalStyle(patch: Partial<HymnalProjectorStyle>) {
    onChangeHymnalConfig({
      ...hymnalConfig,
      activeThemeId: null,
      projectorStyle: {
        ...hymnalConfig.projectorStyle,
        ...patch,
      },
    });
  }

  async function handlePickBibleBackgroundImage() {
    setBibleMediaError(null);
    try {
      await onPickBackgroundImage();
    } catch (err) {
      setBibleMediaError(String(err));
    }
  }

  async function handlePickBibleBackgroundVideo() {
    setBibleMediaError(null);
    try {
      await onPickBackgroundVideo();
    } catch (err) {
      setBibleMediaError(String(err));
    }
  }

  async function handlePickHymnalBackgroundImage() {
    setHymnalMediaError(null);
    try {
      const selected = await open({
        multiple: false,
        title: "Seleccionar imagen de fondo para himnos",
        filters: [
          { name: "Imágenes", extensions: ["png", "jpg", "jpeg", "webp"] },
        ],
      });
      if (typeof selected !== "string") return;
      const dataUrl = await readImageAsDataUrl(selected);
      handleUpdateHymnalStyle({
        backgroundImage: dataUrl,
        backgroundVideo: null,
      });
    } catch (err) {
      setHymnalMediaError(String(err));
    }
  }

  async function handlePickHymnalBackgroundVideo() {
    setHymnalMediaError(null);
    try {
      const selected = await open({
        multiple: false,
        title: "Seleccionar video de fondo para himnos",
        filters: [
          { name: "Videos", extensions: ["mp4", "webm", "mov", "m4v"] },
        ],
      });
      if (typeof selected !== "string") return;
      const videoId = await registerBackgroundVideo(selected);
      handleUpdateHymnalStyle({
        backgroundImage: null,
        backgroundVideo: videoId,
      });
    } catch (err) {
      setHymnalMediaError(String(err));
    }
  }

  function buildBibleThemeStyle(
    base?: HymnalProjectorStyle
  ): HymnalProjectorStyle {
    return {
      fontFamily: projectorConfig.fontFamily,
      backgroundColor: projectorConfig.backgroundColor,
      textColor: projectorConfig.textColor,
      textAlign: base?.textAlign ?? "center",
      alignCover: base?.alignCover ?? false,
      backgroundImage: projectorBackgroundImage,
      backgroundVideo: projectorConfig.backgroundVideo,
      bgVideoLoop: projectorConfig.bgVideoLoop,
      bgVideoFade: projectorConfig.bgVideoFade,
      bgBlur: projectorConfig.bgBlur,
      bgBrightness: projectorConfig.bgBrightness,
      bgContrast: projectorConfig.bgContrast,
      bgSaturate: projectorConfig.bgSaturate,
      bgOverlayOpacity: projectorConfig.bgOverlayOpacity,
    };
  }

  function handleSaveBibleTheme() {
    const trimmed = bibleThemeNameDraft.trim();
    if (!trimmed) return;

    const existing = hymnalConfig.savedThemes.find(
      (theme) => theme.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    const styleCopy = buildBibleThemeStyle(existing?.style);

    if (existing) {
      onChangeHymnalConfig({
        ...hymnalConfig,
        savedThemes: hymnalConfig.savedThemes.map((theme) =>
          theme.id === existing.id
            ? { ...theme, name: trimmed, style: styleCopy }
            : theme
        ),
      });
      onChangeProjectorConfig({
        ...projectorConfig,
        activeThemeId: existing.id,
      });
    } else {
      const created: HymnalTheme = {
        id: createClientId("theme"),
        name: trimmed,
        style: styleCopy,
      };
      onChangeHymnalConfig({
        ...hymnalConfig,
        savedThemes: [...hymnalConfig.savedThemes, created],
      });
      onChangeProjectorConfig({
        ...projectorConfig,
        activeThemeId: created.id,
      });
    }
    setBibleThemeNameDraft("");
  }

  async function applyBibleThemeToConfig(theme: HymnalTheme) {
    setBibleMediaError(null);
    const normalized = normalizeHymnalProjectorStyle(theme.style);
    onChangeProjectorConfig({
      ...projectorConfig,
      fontFamily: normalized.fontFamily,
      backgroundColor: normalized.backgroundColor,
      textColor: normalized.textColor,
      backgroundVideo: normalized.backgroundVideo,
      bgVideoLoop: normalized.bgVideoLoop,
      bgVideoFade: normalized.bgVideoFade,
      bgBlur: normalized.bgBlur,
      bgBrightness: normalized.bgBrightness,
      bgContrast: normalized.bgContrast,
      bgSaturate: normalized.bgSaturate,
      bgOverlayOpacity: normalized.bgOverlayOpacity,
      activeThemeId: theme.id,
    });
    try {
      await onApplyBackgroundImageDataUrl(normalized.backgroundImage);
    } catch (err) {
      setBibleMediaError(String(err));
    }
  }

  async function handleApplyBibleTheme(theme: HymnalTheme) {
    if (bibleEditingThemeId) {
      bibleEditSnapshotRef.current = null;
      setBibleEditingThemeId(null);
      setBibleEditingThemeName("");
    }
    await applyBibleThemeToConfig(theme);
  }

  async function handleStartEditBibleTheme(theme: HymnalTheme) {
    if (bibleEditingThemeId === theme.id) return;
    if (!bibleEditingThemeId) {
      bibleEditSnapshotRef.current = {
        config: projectorConfig,
        backgroundImage: projectorBackgroundImage,
      };
    }
    setBibleEditingThemeId(theme.id);
    setBibleEditingThemeName(theme.name);
    await applyBibleThemeToConfig(theme);
  }

  function handleSaveBibleThemeEdit() {
    const trimmed = bibleEditingThemeName.trim();
    if (!trimmed || !bibleEditingThemeId) return;

    const existing = hymnalConfig.savedThemes.find(
      (theme) => theme.id === bibleEditingThemeId
    );
    const styleCopy = buildBibleThemeStyle(existing?.style);

    onChangeHymnalConfig({
      ...hymnalConfig,
      savedThemes: hymnalConfig.savedThemes.map((theme) =>
        theme.id === bibleEditingThemeId
          ? { ...theme, name: trimmed, style: styleCopy }
          : theme
      ),
    });
    onChangeProjectorConfig({
      ...projectorConfig,
      activeThemeId: bibleEditingThemeId,
    });
    bibleEditSnapshotRef.current = null;
    setBibleEditingThemeId(null);
    setBibleEditingThemeName("");
  }

  async function handleCancelEditBibleTheme() {
    const snapshot = bibleEditSnapshotRef.current;
    bibleEditSnapshotRef.current = null;
    setBibleEditingThemeId(null);
    setBibleEditingThemeName("");
    if (!snapshot) return;

    setBibleMediaError(null);
    onChangeProjectorConfig({
      ...projectorConfig,
      fontFamily: snapshot.config.fontFamily,
      backgroundColor: snapshot.config.backgroundColor,
      textColor: snapshot.config.textColor,
      backgroundVideo: snapshot.config.backgroundVideo,
      bgVideoLoop: snapshot.config.bgVideoLoop,
      bgVideoFade: snapshot.config.bgVideoFade,
      bgBlur: snapshot.config.bgBlur,
      bgBrightness: snapshot.config.bgBrightness,
      bgContrast: snapshot.config.bgContrast,
      bgSaturate: snapshot.config.bgSaturate,
      bgOverlayOpacity: snapshot.config.bgOverlayOpacity,
      activeThemeId: snapshot.config.activeThemeId,
    });
    try {
      await onApplyBackgroundImageDataUrl(snapshot.backgroundImage);
    } catch (err) {
      setBibleMediaError(String(err));
    }
  }

  function handleSaveHymnalTheme() {
    const trimmed = themeNameDraft.trim();
    if (!trimmed) return;

    const styleCopy: HymnalProjectorStyle = { ...hymnalConfig.projectorStyle };
    const existing = hymnalConfig.savedThemes.find(
      (theme) => theme.name.trim().toLowerCase() === trimmed.toLowerCase()
    );

    if (existing) {
      onChangeHymnalConfig({
        ...hymnalConfig,
        activeThemeId: existing.id,
        savedThemes: hymnalConfig.savedThemes.map((theme) =>
          theme.id === existing.id
            ? { ...theme, name: trimmed, style: styleCopy }
            : theme
        ),
      });
    } else {
      const created: HymnalTheme = {
        id: createClientId("theme"),
        name: trimmed,
        style: styleCopy,
      };
      onChangeHymnalConfig({
        ...hymnalConfig,
        activeThemeId: created.id,
        savedThemes: [...hymnalConfig.savedThemes, created],
      });
    }
    setThemeNameDraft("");
  }

  function handleApplyHymnalTheme(theme: HymnalTheme) {
    if (hymnalEditingThemeId) {
      hymnalEditSnapshotRef.current = null;
      setHymnalEditingThemeId(null);
      setHymnalEditingThemeName("");
    }
    setHymnalMediaError(null);
    onChangeHymnalConfig(applyHymnalTheme(hymnalConfig, theme.id));
  }

  function handleStartEditHymnalTheme(theme: HymnalTheme) {
    if (hymnalEditingThemeId === theme.id) return;
    if (!hymnalEditingThemeId) {
      hymnalEditSnapshotRef.current = {
        projectorStyle: { ...hymnalConfig.projectorStyle },
        activeThemeId: hymnalConfig.activeThemeId,
      };
    }
    setHymnalEditingThemeId(theme.id);
    setHymnalEditingThemeName(theme.name);
    setHymnalMediaError(null);
    onChangeHymnalConfig(applyHymnalTheme(hymnalConfig, theme.id));
  }

  function handleSaveHymnalThemeEdit() {
    const trimmed = hymnalEditingThemeName.trim();
    if (!trimmed || !hymnalEditingThemeId) return;

    const styleCopy: HymnalProjectorStyle = { ...hymnalConfig.projectorStyle };
    onChangeHymnalConfig({
      ...hymnalConfig,
      activeThemeId: hymnalEditingThemeId,
      savedThemes: hymnalConfig.savedThemes.map((theme) =>
        theme.id === hymnalEditingThemeId
          ? { ...theme, name: trimmed, style: styleCopy }
          : theme
      ),
    });
    hymnalEditSnapshotRef.current = null;
    setHymnalEditingThemeId(null);
    setHymnalEditingThemeName("");
  }

  function handleCancelEditHymnalTheme() {
    const snapshot = hymnalEditSnapshotRef.current;
    hymnalEditSnapshotRef.current = null;
    setHymnalEditingThemeId(null);
    setHymnalEditingThemeName("");
    setHymnalMediaError(null);
    if (!snapshot) return;

    onChangeHymnalConfig({
      ...hymnalConfig,
      projectorStyle: snapshot.projectorStyle,
      activeThemeId: snapshot.activeThemeId,
    });
  }

  function handleDeleteSharedTheme(themeId: string) {
    onChangeHymnalConfig({
      ...hymnalConfig,
      activeThemeId:
        hymnalConfig.activeThemeId === themeId
          ? null
          : hymnalConfig.activeThemeId,
      savedThemes: hymnalConfig.savedThemes.filter(
        (theme) => theme.id !== themeId
      ),
    });
    if (projectorConfig.activeThemeId === themeId) {
      onChangeProjectorConfig({
        ...projectorConfig,
        activeThemeId: null,
      });
    }
  }

  async function handleExportHymnalClick() {
    setHymnalBackupMessage(null);
    try {
      const result = await onExportHymnalConfig();
      if (result) {
        setHymnalBackupMessage({ type: "success", text: result });
      }
    } catch (err) {
      setHymnalBackupMessage({ type: "error", text: String(err) });
    }
  }

  async function handleImportHymnalClick() {
    setHymnalBackupMessage(null);
    try {
      const result = await onImportHymnalConfig();
      if (result) {
        setHymnalBackupMessage({ type: "success", text: result });
      }
    } catch (err) {
      setHymnalBackupMessage({ type: "error", text: String(err) });
    }
  }

  const primarySwatches = PRIMARY_COLOR_OPTIONS.filter(
    (item) => item.group === "primary"
  );
  const secondarySwatches = PRIMARY_COLOR_OPTIONS.filter(
    (item) => item.group === "secondary"
  );

  const bibleBgVideoUrl = resolveBackgroundVideoUrl(
    projectorConfig.backgroundVideo
  );
  const hasBibleBgMedia = Boolean(bibleBgVideoUrl || projectorBackgroundImage);
  const previewBibleVersion =
    installedVersions.find((v) => v.id === defaultBibleVersionId)?.id ||
    installedVersions[0]?.id ||
    "RVR1960";
  const biblePreviewMetaText = [
    projectorConfig.showVerseReference ? "Génesis 1:1" : null,
    projectorConfig.showVerseVersion ? previewBibleVersion : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const hymnalBgVideoUrl = resolveBackgroundVideoUrl(
    hymnalConfig.projectorStyle.backgroundVideo
  );
  const hasHymnalBgMedia = Boolean(
    hymnalBgVideoUrl || hymnalConfig.projectorStyle.backgroundImage
  );
  const hymnalCoverTextAlign = hymnalConfig.projectorStyle.alignCover
    ? hymnalConfig.projectorStyle.textAlign
    : "center";
  const hymnalPreviewFadeStyle = hymnalPreviewFadeFrom;
  const hymnalPreviewFadeBgVideoUrl = resolveBackgroundVideoUrl(
    hymnalPreviewFadeStyle?.backgroundVideo
  );
  const hymnalPreviewFadeHasBgVideo = Boolean(
    hymnalPreviewFadeStyle &&
      hymnalPreviewFadeBgVideoUrl
  );
  const hymnalPreviewFadeHasBgImage = Boolean(
    hymnalPreviewFadeStyle &&
      !hymnalPreviewFadeHasBgVideo &&
      hymnalPreviewFadeStyle.backgroundImage
  );
  const hymnalPreviewFadeFilter = hymnalPreviewFadeStyle
    ? `blur(${hymnalPreviewFadeStyle.bgBlur}px) brightness(${hymnalPreviewFadeStyle.bgBrightness}%) contrast(${hymnalPreviewFadeStyle.bgContrast}%) saturate(${hymnalPreviewFadeStyle.bgSaturate}%)`
    : "none";
  const showHymnalPreviewFade = Boolean(hymnalPreviewFadeStyle);

  const navItems: { id: SettingsSection; label: string; icon: typeof Palette }[] =
    [
      { id: "appearance", label: "Apariencia y tema", icon: Palette },
      { id: "projector", label: "Segunda pantalla", icon: Monitor },
      { id: "bible", label: "Biblia", icon: BookOpen },
      { id: "hymnal", label: "Himnos", icon: Music },
      { id: "shortcuts", label: "Atajos y apuntador", icon: Keyboard },
      { id: "system", label: "Actualizaciones y respaldo", icon: Wrench },
    ];

  return (
    <div className="flex h-full overflow-hidden bg-slate-50 dark:bg-slate-950">
      <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={onBack}
          className="mb-5 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Volver
        </button>

        <h1 className="mb-3 px-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Configuración
        </h1>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </aside>

      <main className="flex-1 overflow-y-auto px-8 py-8">
        <div className="mx-auto max-w-3xl space-y-6">
          {activeSection === "appearance" && (
            <>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Apariencia y tema
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Personaliza el modo visual y los colores de identidad de la
                  aplicación.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                      {isDarkMode ? (
                        <Sun className="h-5 w-5" />
                      ) : (
                        <Moon className="h-5 w-5" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Modo oscuro
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isDarkMode
                          ? "Activado para entornos con poca luz"
                          : "Desactivado (modo claro)"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isDarkMode}
                    onClick={onToggleDarkMode}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      isDarkMode
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        isDarkMode ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Colores primarios
                  </h3>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {primarySwatches.map((option) => {
                      const isSelected = option.id === primaryColor;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => onChangePrimaryColor(option.id)}
                          className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                            isSelected
                              ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg shadow-xs ${
                              option.id === "warm"
                                ? "text-slate-950"
                                : "text-white"
                            }`}
                            style={{ backgroundColor: option.swatchHex }}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-bold">
                              {option.label}
                            </span>
                            <span className="block text-[10px] uppercase opacity-65">
                              {option.swatchHex}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Colores secundarios
                  </h3>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {secondarySwatches.map((option) => {
                      const isSelected = option.id === primaryColor;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => onChangePrimaryColor(option.id)}
                          className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                            isSelected
                              ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg shadow-xs ${
                              option.id === "warm"
                                ? "text-slate-950"
                                : "text-white"
                            }`}
                            style={{ backgroundColor: option.swatchHex }}
                          >
                            {isSelected && <Check className="h-3.5 w-3.5" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-bold">
                              {option.label}
                            </span>
                            <span className="block text-[10px] uppercase opacity-65">
                              {option.swatchHex}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeSection === "projector" && (
            <>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Segunda pantalla
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Configura el monitor compartido de proyección para Biblia e
                  Himnario.
                </p>
              </div>

              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Habilitar proyección
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Abre la ventana en pantalla completa en el monitor elegido
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={projectorConfig.enabled}
                    onClick={() =>
                      onChangeProjectorConfig({
                        ...projectorConfig,
                        enabled: !projectorConfig.enabled,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      projectorConfig.enabled
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        projectorConfig.enabled
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="projector-monitor-select"
                      className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                    >
                      Pantalla de proyección
                    </label>
                    <button
                      type="button"
                      onClick={loadMonitors}
                      disabled={loadingMonitors}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline disabled:opacity-50 dark:text-primary-400"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${loadingMonitors ? "animate-spin" : ""}`}
                      />
                      Detectar pantallas
                    </button>
                  </div>
                  <CustomSelect
                    id="projector-monitor-select"
                    value={String(projectorConfig.monitorIndex)}
                    options={
                      monitors.length === 0
                        ? [{ value: "0", label: "Pantalla 1" }]
                        : monitors.map((monitor) => ({
                            value: String(monitor.index),
                            label: `Pantalla ${monitor.index + 1} — ${monitor.width}×${monitor.height}${
                              monitor.is_primary ? " (Principal)" : ""
                            }`,
                          }))
                    }
                    onChange={(nextValue) =>
                      onChangeProjectorConfig({
                        ...projectorConfig,
                        monitorIndex: Number(nextValue),
                      })
                    }
                    ariaLabel="Pantalla de proyección"
                  />
                </div>
              </div>
            </>
          )}

          {activeSection === "bible" && (
            <>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Biblia
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Elige la Biblia por defecto, el modo de envío y el estilo de
                  segunda pantalla para los versículos.
                </p>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <label
                    htmlFor="default-bible-select"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Biblia por defecto
                  </label>
                  <p className="mb-2.5 text-xs text-slate-500 dark:text-slate-400">
                    Versión que se cargará automáticamente al abrir la
                    aplicación.
                  </p>
                  {installedVersions.length === 0 ? (
                    <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                      Aún no tienes Biblias descargadas.
                    </p>
                  ) : (
                    <CustomSelect
                      id="default-bible-select"
                      value={
                        installedVersions.some(
                          (v) => v.id === defaultBibleVersionId
                        )
                          ? defaultBibleVersionId
                          : installedVersions[0].id
                      }
                      options={installedVersions.map((version) => ({
                        value: version.id,
                        label: `${version.id} — ${version.name}`,
                      }))}
                      onChange={onChangeDefaultBibleVersionId}
                      searchable={true}
                      searchLabel="Buscar Biblia por defecto"
                      emptyText="No se encontraron versiones"
                      ariaLabel="Biblia por defecto"
                    />
                  )}
                </div>

                <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={onOpenVersions}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-left transition-colors hover:border-primary-400 hover:bg-primary-50/50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-primary-500 dark:hover:bg-primary-950/30"
                  >
                    <span className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                        <Download className="h-5 w-5" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                          Descargar versiones de la Biblia
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400">
                          Descarga Biblias en cualquier idioma para uso sin
                          internet
                        </span>
                      </span>
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Modo de envío a pantalla
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeProjectorConfig({
                          ...projectorConfig,
                          projectionMode: "click",
                        })
                      }
                      className={`rounded-xl border px-4 py-3 text-left text-xs font-semibold transition-colors ${
                        projectorConfig.projectionMode === "click"
                          ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      Al hacer clic
                      <span className="mt-0.5 block text-[11px] font-normal opacity-75">
                        Proyecta el versículo de inmediato
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeProjectorConfig({
                          ...projectorConfig,
                          projectionMode: "manual",
                        })
                      }
                      className={`rounded-xl border px-4 py-3 text-left text-xs font-semibold transition-colors ${
                        projectorConfig.projectionMode === "manual"
                          ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      Manual (Mostrar)
                      <span className="mt-0.5 block text-[11px] font-normal opacity-75">
                        Botón o{" "}
                        {formatShortcutLabel(shortcutsConfig.showVerseShortcut)}
                      </span>
                    </button>
                  </div>

                  {projectorConfig.projectionMode === "manual" && (
                    <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                      <div className="pr-4">
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Proyectar al cambiar con flechas
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          Al usar flechas, atajos o apuntador se actualiza sin
                          dar clic en Mostrar
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={projectorConfig.autoProjectOnNavigate}
                        onClick={() =>
                          onChangeProjectorConfig({
                            ...projectorConfig,
                            autoProjectOnNavigate:
                              !projectorConfig.autoProjectOnNavigate,
                          })
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                          projectorConfig.autoProjectOnNavigate
                            ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                            : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            projectorConfig.autoProjectOnNavigate
                              ? "translate-x-6"
                              : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Estilo de segunda pantalla de Biblia
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Personaliza la letra, colores, fondo y temas compartidos al
                    proyectar versículos.
                  </p>
                </div>

                <SavedThemesSection
                  inputId="bible-theme-name-input"
                  themes={hymnalConfig.savedThemes}
                  activeThemeId={projectorConfig.activeThemeId}
                  editingThemeId={bibleEditingThemeId}
                  editingName={bibleEditingThemeName}
                  onChangeEditingName={setBibleEditingThemeName}
                  draftName={bibleThemeNameDraft}
                  onChangeDraftName={setBibleThemeNameDraft}
                  onApplyTheme={(theme) => void handleApplyBibleTheme(theme)}
                  onStartEditTheme={(theme) =>
                    void handleStartEditBibleTheme(theme)
                  }
                  onSaveEditTheme={handleSaveBibleThemeEdit}
                  onCancelEditTheme={() => void handleCancelEditBibleTheme()}
                  onSaveTheme={handleSaveBibleTheme}
                  onDeleteTheme={handleDeleteSharedTheme}
                />

                <ProjectorStyleFields
                  idPrefix="projector"
                  styleValue={{
                    fontFamily: projectorConfig.fontFamily,
                    backgroundColor: projectorConfig.backgroundColor,
                    textColor: projectorConfig.textColor,
                    textAlign: "center",
                    alignCover: false,
                    backgroundImage: projectorBackgroundImage,
                    backgroundVideo: projectorConfig.backgroundVideo,
                    bgVideoLoop: projectorConfig.bgVideoLoop,
                    bgVideoFade: projectorConfig.bgVideoFade,
                    bgBlur: projectorConfig.bgBlur,
                    bgBrightness: projectorConfig.bgBrightness,
                    bgContrast: projectorConfig.bgContrast,
                    bgSaturate: projectorConfig.bgSaturate,
                    bgOverlayOpacity: projectorConfig.bgOverlayOpacity,
                  }}
                  onChange={(patch) =>
                    onChangeProjectorConfig({
                      ...projectorConfig,
                      activeThemeId: null,
                      ...patch,
                    })
                  }
                  onPickBackgroundImage={handlePickBibleBackgroundImage}
                  onClearBackgroundImage={() => {
                    setBibleMediaError(null);
                    return onClearBackgroundImage();
                  }}
                  onPickBackgroundVideo={handlePickBibleBackgroundVideo}
                  onClearBackgroundVideo={() => {
                    setBibleMediaError(null);
                    return onClearBackgroundVideo();
                  }}
                  mediaError={bibleMediaError}
                />

                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Cita bíblica y versión
                  </span>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Mostrar cita bíblica
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Muestra el libro, capítulo y versículo en pantalla
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={projectorConfig.showVerseReference}
                      onClick={() =>
                        onChangeProjectorConfig({
                          ...projectorConfig,
                          showVerseReference:
                            !projectorConfig.showVerseReference,
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        projectorConfig.showVerseReference
                          ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                          : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          projectorConfig.showVerseReference
                            ? "translate-x-6"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Mostrar versión de la Biblia
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Incluye el código de la traducción junto a la cita
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={projectorConfig.showVerseVersion}
                      onClick={() =>
                        onChangeProjectorConfig({
                          ...projectorConfig,
                          showVerseVersion: !projectorConfig.showVerseVersion,
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        projectorConfig.showVerseVersion
                          ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                          : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          projectorConfig.showVerseVersion
                            ? "translate-x-6"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
                    <span className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Posición de cita y versión
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeProjectorConfig({
                            ...projectorConfig,
                            verseMetaPosition: "top",
                          })
                        }
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          projectorConfig.verseMetaPosition === "top"
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                      >
                        Parte superior
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeProjectorConfig({
                            ...projectorConfig,
                            verseMetaPosition: "bottom",
                          })
                        }
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          projectorConfig.verseMetaPosition === "bottom"
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                      >
                        Parte inferior
                      </button>
                    </div>
                  </div>

                  <label className="block border-t border-slate-200 pt-3 dark:border-slate-800">
                    <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span>Tamaño de cita y versión</span>
                      <span className="tabular-nums">
                        {projectorConfig.verseMetaFontSize}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={200}
                      step={5}
                      value={projectorConfig.verseMetaFontSize}
                      onChange={(e) =>
                        onChangeProjectorConfig({
                          ...projectorConfig,
                          verseMetaFontSize: Number(e.target.value),
                        })
                      }
                      className="w-full cursor-pointer accent-primary-600 dark:accent-primary-400"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Vista previa en vivo
                  </span>
                  <div
                    style={{
                      backgroundColor: projectorConfig.backgroundColor,
                      color: projectorConfig.textColor,
                      fontFamily: projectorConfig.fontFamily,
                    }}
                    className="relative overflow-hidden rounded-2xl border border-slate-300 px-8 py-10 text-center dark:border-slate-700"
                  >
                    {bibleBgVideoUrl ? (
                      <>
                        <BackgroundVideoLayer
                          src={bibleBgVideoUrl}
                          loop={projectorConfig.bgVideoLoop}
                          fade={projectorConfig.bgVideoFade}
                          filter={`blur(${projectorConfig.bgBlur}px) brightness(${projectorConfig.bgBrightness}%) contrast(${projectorConfig.bgContrast}%) saturate(${projectorConfig.bgSaturate}%)`}
                        />
                        <div
                          style={{
                            backgroundColor: `rgba(0, 0, 0, ${projectorConfig.bgOverlayOpacity / 100})`,
                          }}
                          className="pointer-events-none absolute inset-0 z-[3]"
                        />
                      </>
                    ) : (
                      projectorBackgroundImage && (
                        <>
                          <img
                            src={projectorBackgroundImage}
                            alt=""
                            style={{
                              filter: `blur(${projectorConfig.bgBlur}px) brightness(${projectorConfig.bgBrightness}%) contrast(${projectorConfig.bgContrast}%) saturate(${projectorConfig.bgSaturate}%)`,
                            }}
                            className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover"
                          />
                          <div
                            style={{
                              backgroundColor: `rgba(0, 0, 0, ${projectorConfig.bgOverlayOpacity / 100})`,
                            }}
                            className="pointer-events-none absolute inset-0 z-[3]"
                          />
                        </>
                      )
                    )}
                    {biblePreviewMetaText &&
                      projectorConfig.verseMetaPosition === "top" && (
                        <p
                          style={{
                            fontSize: `${(0.75 * projectorConfig.verseMetaFontSize) / 100}rem`,
                            textShadow: hasBibleBgMedia
                              ? "0 2px 10px rgba(0, 0, 0, 0.55)"
                              : "none",
                          }}
                          className="relative z-10 mb-3 font-bold tracking-wide opacity-80"
                        >
                          {biblePreviewMetaText}
                        </p>
                      )}
                    <p
                      style={{
                        textShadow: hasBibleBgMedia
                          ? "0 2px 12px rgba(0, 0, 0, 0.55)"
                          : "none",
                      }}
                      className="relative z-10 text-lg font-semibold leading-snug"
                    >
                      En el principio creó Dios los cielos y la tierra.
                    </p>
                    {biblePreviewMetaText &&
                      projectorConfig.verseMetaPosition === "bottom" && (
                        <p
                          style={{
                            fontSize: `${(0.75 * projectorConfig.verseMetaFontSize) / 100}rem`,
                            textShadow: hasBibleBgMedia
                              ? "0 2px 10px rgba(0, 0, 0, 0.55)"
                              : "none",
                          }}
                          className="relative z-10 mt-3 font-bold tracking-wide opacity-80"
                        >
                          {biblePreviewMetaText}
                        </p>
                      )}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeSection === "hymnal" && (
            <>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Himnos
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Configura las carpetas de audio, el estilo propio de segunda
                  pantalla, los temas guardados y la automatización del
                  proyector.
                </p>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Carpetas de medios del Himnario
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Selecciona manualmente las carpetas donde guardas los
                    archivos .mp3 y, opcionalmente, las imágenes de diapositivas
                    en este equipo.
                  </p>
                </div>

                {audioFolderError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
                    {audioFolderError}
                  </div>
                )}

                <div className="space-y-3">
                  {(
                    [
                      {
                        folderType: "sung" as HymnalMediaFolderType,
                        title: "Audios cantados",
                        description:
                          "Archivos .mp3 con voz y acompañamiento del himnario",
                        dir: audioFolders?.sung_dir ?? null,
                        isValid: Boolean(audioFolders?.sung_valid),
                        count: audioFolders?.sung_mp3_count ?? 0,
                        singularLabel: "archivo .mp3",
                        pluralLabel: "archivos .mp3",
                        emptyWarning:
                          "La carpeta es accesible, pero no contiene archivos .mp3 en su nivel principal.",
                      },
                      {
                        folderType: "instrumental" as HymnalMediaFolderType,
                        title: "Audios instrumentales",
                        description:
                          "Archivos .mp3 solo instrumentales para acompañar el canto",
                        dir: audioFolders?.instrumental_dir ?? null,
                        isValid: Boolean(audioFolders?.instrumental_valid),
                        count: audioFolders?.instrumental_mp3_count ?? 0,
                        singularLabel: "archivo .mp3",
                        pluralLabel: "archivos .mp3",
                        emptyWarning:
                          "La carpeta es accesible, pero no contiene archivos .mp3 en su nivel principal.",
                      },
                      {
                        folderType: "slides" as HymnalMediaFolderType,
                        title: "Imágenes de diapositivas (opcional)",
                        description:
                          "Debe apuntar a la carpeta Letra (que contiene subcarpetas numeradas como 001 - ... con las imágenes .jpg)",
                        dir: audioFolders?.slides_dir ?? null,
                        isValid: Boolean(audioFolders?.slides_valid),
                        count: audioFolders?.slides_folder_count ?? 0,
                        singularLabel: "carpeta de himno",
                        pluralLabel: "carpetas de himnos",
                        emptyWarning:
                          "La carpeta es accesible, pero no contiene subcarpetas numeradas de himnos.",
                      },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.folderType}
                      className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.description}
                          </p>
                        </div>

                        {item.dir ? (
                          item.isValid ? (
                            <span className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                              {item.count}{" "}
                              {item.count === 1
                                ? item.singularLabel
                                : item.pluralLabel}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-300">
                              <AlertTriangle className="h-3 w-3" />
                              Carpeta no encontrada
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                            Sin configurar
                          </span>
                        )}
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                        <span
                          className="block truncate"
                          title={item.dir ?? "Sin configurar"}
                        >
                          {item.dir ?? "Sin configurar"}
                        </span>
                      </div>

                      {item.dir && !item.isValid && (
                        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                          La carpeta configurada no existe o fue movida.
                          Selecciona una nueva ubicación o quítala.
                        </p>
                      )}

                      {item.dir && item.isValid && item.count === 0 && (
                        <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                          {item.emptyWarning}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={loadingAudioFolders}
                          onClick={() => handlePickAudioFolder(item.folderType)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-50 dark:bg-primary-500 dark:hover:bg-primary-400"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          Seleccionar carpeta
                        </button>

                        {item.dir && (
                          <button
                            type="button"
                            disabled={loadingAudioFolders}
                            onClick={() =>
                              handleClearAudioFolder(item.folderType)
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/70"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Abrir proyector automáticamente al reproducir el himno
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Abre la segunda pantalla y proyecta la diapositiva activa
                      al iniciar la reproducción
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hymnalConfig.autoOpenProjectorOnPlay}
                    onClick={() =>
                      onChangeHymnalConfig({
                        ...hymnalConfig,
                        autoOpenProjectorOnPlay:
                          !hymnalConfig.autoOpenProjectorOnPlay,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      hymnalConfig.autoOpenProjectorOnPlay
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        hymnalConfig.autoOpenProjectorOnPlay
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Cerrar proyector al finalizar el himno
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Cierra automáticamente la ventana de proyección cuando
                      termina el himno o la lista de reproducción
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hymnalConfig.closeProjectorOnHymnEnd}
                    onClick={() =>
                      onChangeHymnalConfig({
                        ...hymnalConfig,
                        closeProjectorOnHymnEnd:
                          !hymnalConfig.closeProjectorOnHymnEnd,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      hymnalConfig.closeProjectorOnHymnEnd
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        hymnalConfig.closeProjectorOnHymnEnd
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Visualización en diapositivas
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Elige qué elementos informativos se muestran al proyectar las
                    diapositivas del himnario.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Usar imágenes de diapositivas en lugar de texto
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Muestra las imágenes originales de la carpeta
                        configurada cuando estén disponibles; si no, usa texto
                        nativo.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={hymnalConfig.useSlideImages}
                      onClick={() =>
                        onChangeHymnalConfig({
                          ...hymnalConfig,
                          useSlideImages: !hymnalConfig.useSlideImages,
                        })
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        hymnalConfig.useSlideImages
                          ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                          : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          hymnalConfig.useSlideImages
                            ? "translate-x-6"
                            : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                  {hymnalConfig.useSlideImages &&
                    audioFolders &&
                    !audioFolders.slides_valid && (
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                        Aún no hay una carpeta de imágenes válida configurada;
                        mientras tanto se proyectará el texto nativo.
                      </p>
                    )}
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Mostrar título en la parte inferior de las diapositivas
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Incluye el título del himno en el pie de cada estrofa o
                      coro proyectado
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hymnalConfig.showFooterTitle}
                    onClick={() =>
                      onChangeHymnalConfig({
                        ...hymnalConfig,
                        showFooterTitle: !hymnalConfig.showFooterTitle,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      hymnalConfig.showFooterTitle
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        hymnalConfig.showFooterTitle
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <HymnVisibilityRow
                  idPrefix="show-hymn-number"
                  title="Mostrar número de himno"
                  description="Elige si la insignia # aparece en la portada y si el número del himno aparece en el pie de las estrofas."
                  visibility={hymnalConfig.showHymnNumber}
                  onChange={(showHymnNumber) =>
                    onChangeHymnalConfig({
                      ...hymnalConfig,
                      showHymnNumber,
                    })
                  }
                />

                <HymnVisibilityRow
                  idPrefix="show-current-stanza"
                  title="Mostrar estrofa actual"
                  description="Elige si la etiqueta de la diapositiva aparece en la portada y en las estrofas."
                  visibility={hymnalConfig.showCurrentStanza}
                  onChange={(showCurrentStanza) =>
                    onChangeHymnalConfig({
                      ...hymnalConfig,
                      showCurrentStanza,
                    })
                  }
                />

                <label className="block border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>Tamaño de la letra inferior</span>
                    <span className="tabular-nums">
                      {hymnalConfig.footerFontSize}%
                    </span>
                  </div>
                  <p className="mb-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Ajusta el tamaño del número de himno, la estrofa y el título
                    que aparecen en la parte inferior de las diapositivas.
                  </p>
                  <input
                    type="range"
                    min={60}
                    max={200}
                    step={5}
                    value={hymnalConfig.footerFontSize}
                    onChange={(e) =>
                      onChangeHymnalConfig({
                        ...hymnalConfig,
                        footerFontSize: Number(e.target.value),
                      })
                    }
                    className="w-full cursor-pointer accent-primary-600 dark:accent-primary-400"
                  />
                </label>

                <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Mostrar barra de diapositivas
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Muestra la tira inferior con las tarjetas de todas las
                      diapositivas del himno
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hymnalConfig.showSlideStrip}
                    onClick={() =>
                      onChangeHymnalConfig({
                        ...hymnalConfig,
                        showSlideStrip: !hymnalConfig.showSlideStrip,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      hymnalConfig.showSlideStrip
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        hymnalConfig.showSlideStrip
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Transición suave (fade) entre diapositivas
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Aplica un fundido suave al cambiar de diapositiva tanto en
                      modo de imágenes como en modo de texto
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hymnalConfig.slideFadeTransition}
                    onClick={() =>
                      onChangeHymnalConfig({
                        ...hymnalConfig,
                        slideFadeTransition: !hymnalConfig.slideFadeTransition,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      hymnalConfig.slideFadeTransition
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        hymnalConfig.slideFadeTransition
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Segunda pantalla del Himnario y Temas
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Personaliza la apariencia para la proyección de himnos y
                    guarda temas compartidos para usarlos en Biblia e Himnario.
                  </p>
                </div>

                <SavedThemesSection
                  inputId="hymnal-theme-name-input"
                  themes={hymnalConfig.savedThemes}
                  activeThemeId={hymnalConfig.activeThemeId}
                  editingThemeId={hymnalEditingThemeId}
                  editingName={hymnalEditingThemeName}
                  onChangeEditingName={setHymnalEditingThemeName}
                  draftName={themeNameDraft}
                  onChangeDraftName={setThemeNameDraft}
                  onApplyTheme={handleApplyHymnalTheme}
                  onStartEditTheme={handleStartEditHymnalTheme}
                  onSaveEditTheme={handleSaveHymnalThemeEdit}
                  onCancelEditTheme={handleCancelEditHymnalTheme}
                  onSaveTheme={handleSaveHymnalTheme}
                  onDeleteTheme={handleDeleteSharedTheme}
                />

                <ProjectorStyleFields
                  idPrefix="hymnal-projector"
                  styleValue={hymnalConfig.projectorStyle}
                  onChange={handleUpdateHymnalStyle}
                  onPickBackgroundImage={handlePickHymnalBackgroundImage}
                  onClearBackgroundImage={() => {
                    setHymnalMediaError(null);
                    handleUpdateHymnalStyle({ backgroundImage: null });
                  }}
                  onPickBackgroundVideo={handlePickHymnalBackgroundVideo}
                  onClearBackgroundVideo={() => {
                    setHymnalMediaError(null);
                    handleUpdateHymnalStyle({ backgroundVideo: null });
                  }}
                  mediaError={hymnalMediaError}
                  showTextAlign={true}
                />

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Vista previa en vivo
                    </span>
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setHymnalPreviewMode("stanza")}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          hymnalPreviewMode === "stanza"
                            ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                            : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                        }`}
                      >
                        Estrofa
                      </button>
                      <button
                        type="button"
                        onClick={() => setHymnalPreviewMode("cover")}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          hymnalPreviewMode === "cover"
                            ? "bg-primary-600 text-white shadow-xs hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                            : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                        }`}
                      >
                        Portada
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      backgroundColor:
                        hymnalConfig.projectorStyle.backgroundColor,
                      color: hymnalConfig.projectorStyle.textColor,
                      fontFamily: hymnalConfig.projectorStyle.fontFamily,
                      transition: `background-color ${STYLE_FADE_MS}ms ease-in-out, color ${STYLE_FADE_MS}ms ease-in-out`,
                    }}
                    className="relative flex min-h-48 flex-col justify-between overflow-hidden rounded-2xl border border-slate-300 px-8 py-7 text-center dark:border-slate-700"
                  >
                    {hymnalBgVideoUrl ? (
                      <>
                        <BackgroundVideoLayer
                          src={hymnalBgVideoUrl}
                          loop={hymnalConfig.projectorStyle.bgVideoLoop}
                          fade={hymnalConfig.projectorStyle.bgVideoFade}
                          filter={`blur(${hymnalConfig.projectorStyle.bgBlur}px) brightness(${hymnalConfig.projectorStyle.bgBrightness}%) contrast(${hymnalConfig.projectorStyle.bgContrast}%) saturate(${hymnalConfig.projectorStyle.bgSaturate}%)`}
                        />
                        <div
                          style={{
                            backgroundColor: `rgba(0, 0, 0, ${hymnalConfig.projectorStyle.bgOverlayOpacity / 100})`,
                          }}
                          className="pointer-events-none absolute inset-0 z-[3]"
                        />
                      </>
                    ) : (
                      hymnalConfig.projectorStyle.backgroundImage && (
                        <>
                          <img
                            src={hymnalConfig.projectorStyle.backgroundImage}
                            alt=""
                            style={{
                              filter: `blur(${hymnalConfig.projectorStyle.bgBlur}px) brightness(${hymnalConfig.projectorStyle.bgBrightness}%) contrast(${hymnalConfig.projectorStyle.bgContrast}%) saturate(${hymnalConfig.projectorStyle.bgSaturate}%)`,
                            }}
                            className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover"
                          />
                          <div
                            style={{
                              backgroundColor: `rgba(0, 0, 0, ${hymnalConfig.projectorStyle.bgOverlayOpacity / 100})`,
                            }}
                            className="pointer-events-none absolute inset-0 z-[3]"
                          />
                        </>
                      )
                    )}

                    {showHymnalPreviewFade && hymnalPreviewFadeStyle && (
                      <div
                        aria-hidden="true"
                        style={{
                          opacity: hymnalPreviewFadeOpacity,
                          transition: `opacity ${STYLE_FADE_MS}ms ease-in-out`,
                          zIndex: 4,
                        }}
                        className="pointer-events-none absolute inset-0"
                      >
                        <div
                          className="absolute inset-0"
                          style={{ backgroundColor: hymnalPreviewFadeStyle.backgroundColor }}
                        />
                        {hymnalPreviewFadeHasBgVideo && hymnalPreviewFadeBgVideoUrl ? (
                          <>
                            <BackgroundVideoLayer
                              src={hymnalPreviewFadeBgVideoUrl}
                              loop={hymnalPreviewFadeStyle.bgVideoLoop}
                              fade={false}
                              filter={hymnalPreviewFadeFilter}
                            />
                            <div
                              style={{
                                backgroundColor: `rgba(0, 0, 0, ${hymnalPreviewFadeStyle.bgOverlayOpacity / 100})`,
                                zIndex: 3,
                              }}
                              className="pointer-events-none absolute inset-0"
                            />
                          </>
                        ) : hymnalPreviewFadeHasBgImage && hymnalPreviewFadeStyle.backgroundImage ? (
                          <>
                            <img
                              src={hymnalPreviewFadeStyle.backgroundImage}
                              alt=""
                              style={{ filter: hymnalPreviewFadeFilter }}
                              className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover"
                            />
                            <div
                              style={{
                                backgroundColor: `rgba(0, 0, 0, ${hymnalPreviewFadeStyle.bgOverlayOpacity / 100})`,
                              }}
                              className="pointer-events-none absolute inset-0 z-[3]"
                            />
                          </>
                        ) : null}
                      </div>
                    )}

                    {hymnalPreviewMode === "cover" ? (
                      <div
                        style={{
                          textAlign: hymnalCoverTextAlign,
                          textShadow: hasHymnalBgMedia
                            ? "0 2px 12px rgba(0, 0, 0, 0.55)"
                            : "none",
                        }}
                        className={`relative z-10 my-auto flex w-full flex-col gap-2 ${
                          hymnalCoverTextAlign === "left"
                            ? "items-start"
                            : hymnalCoverTextAlign === "right"
                            ? "items-end"
                            : "items-center"
                        }`}
                      >
                        {hymnalConfig.showCurrentStanza.cover && (
                          <span className="rounded-lg border border-slate-400/50 px-2 py-0.5 text-[10px] font-bold tracking-wide opacity-85">
                            Portada
                          </span>
                        )}
                        {hymnalConfig.showHymnNumber.cover && (
                          <span
                            style={{
                              backgroundColor:
                                "color-mix(in srgb, currentColor 12%, transparent)",
                              borderColor:
                                "color-mix(in srgb, currentColor 28%, transparent)",
                            }}
                            className="inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold tracking-wider tabular-nums"
                          >
                            #001
                          </span>
                        )}
                        <p className="text-xl font-bold tracking-tight">
                          Cantad alegres al Señor
                        </p>
                        <p className="text-xs font-semibold opacity-80">
                          Salmos 100:1-2
                        </p>
                      </div>
                    ) : (
                      <>
                        <div
                          style={{
                            textAlign: hymnalConfig.projectorStyle.textAlign,
                            textShadow: hasHymnalBgMedia
                              ? "0 2px 12px rgba(0, 0, 0, 0.55)"
                              : "none",
                          }}
                          className="relative z-10 my-auto w-full space-y-1 text-base font-semibold leading-snug"
                        >
                          <p>Cantad alegres al Señor,</p>
                          <p>mortales todos por doquier;</p>
                          <p>servidle siempre con fervor,</p>
                          <p>obedecedle con placer.</p>
                        </div>

                        {(hymnalConfig.showHymnNumber.stanzas ||
                          hymnalConfig.showFooterTitle ||
                          hymnalConfig.showCurrentStanza.stanzas) && (
                          <p
                            style={{
                              fontSize: `${
                                (0.75 * hymnalConfig.footerFontSize) / 100
                              }rem`,
                              textShadow: hasHymnalBgMedia
                                ? "0 2px 10px rgba(0, 0, 0, 0.55)"
                                : "none",
                            }}
                            className="relative z-10 mt-4 font-bold tracking-wide opacity-85"
                          >
                            {[
                              hymnalConfig.showHymnNumber.stanzas
                                ? "#001"
                                : null,
                              hymnalConfig.showFooterTitle
                                ? "Cantad alegres al Señor"
                                : null,
                              hymnalConfig.showCurrentStanza.stanzas
                                ? "Estrofa 1"
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Detener himno y cerrar proyector
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Presiona la tecla Esc en cualquier momento para detener la
                      reproducción del himno y cerrar el proyector
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                    Esc
                  </span>
                </div>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Respaldo de configuración de himnos (JSON)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Exporta o importa el estilo de segunda pantalla del
                    himnario, temas guardados, favoritos y listas de
                    reproducción.
                  </p>
                </div>

                {hymnalBackupMessage && (
                  <div
                    className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
                      hymnalBackupMessage.type === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                    }`}
                  >
                    {hymnalBackupMessage.text}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleExportHymnalClick}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                  >
                    <FileDown className="h-4 w-4" />
                    Exportar configuración de himnos (.json)
                  </button>

                  <button
                    type="button"
                    onClick={handleImportHymnalClick}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileUp className="h-4 w-4" />
                    Importar configuración de himnos (.json)
                  </button>
                </div>
              </div>
            </>
          )}

          {activeSection === "shortcuts" && (
            <>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Atajos de teclado y apuntador
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Configura cómo avanzar o retroceder versículos y el comando
                  para mostrar en la segunda pantalla.
                </p>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Cambiar versículo con teclado
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Habilita atajos de teclado para avanzar y retroceder
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shortcutsConfig.navEnabled}
                    onClick={() =>
                      onChangeShortcutsConfig({
                        ...shortcutsConfig,
                        navEnabled: !shortcutsConfig.navEnabled,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      shortcutsConfig.navEnabled
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        shortcutsConfig.navEnabled
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {shortcutsConfig.navEnabled && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeShortcutsConfig({
                            ...shortcutsConfig,
                            prevVerseShortcut: "Ctrl+ArrowLeft",
                            nextVerseShortcut: "Ctrl+ArrowRight",
                          })
                        }
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-400 hover:bg-primary-50/40 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-primary-400 dark:hover:bg-slate-900"
                      >
                        Ctrl + Flechas
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeShortcutsConfig({
                            ...shortcutsConfig,
                            prevVerseShortcut: "ArrowLeft",
                            nextVerseShortcut: "ArrowRight",
                          })
                        }
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-400 hover:bg-primary-50/40 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-primary-400 dark:hover:bg-slate-900"
                      >
                        Solo flechas
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Versículo anterior
                      </span>
                      <button
                        type="button"
                        onClick={() => setCapturingField("prevVerseShortcut")}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                          capturingField === "prevVerseShortcut"
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950 dark:text-primary-300"
                            : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                      >
                        {capturingField === "prevVerseShortcut"
                          ? "Presiona tecla..."
                          : formatShortcutLabel(
                              shortcutsConfig.prevVerseShortcut
                            )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Versículo siguiente
                      </span>
                      <button
                        type="button"
                        onClick={() => setCapturingField("nextVerseShortcut")}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                          capturingField === "nextVerseShortcut"
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950 dark:text-primary-300"
                            : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                      >
                        {capturingField === "nextVerseShortcut"
                          ? "Presiona tecla..."
                          : formatShortcutLabel(
                              shortcutsConfig.nextVerseShortcut
                            )}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Usar apuntador de presentaciones
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Permite avanzar y retroceder con RePág / AvPág
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shortcutsConfig.presenterEnabled}
                    onClick={() =>
                      onChangeShortcutsConfig({
                        ...shortcutsConfig,
                        presenterEnabled: !shortcutsConfig.presenterEnabled,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      shortcutsConfig.presenterEnabled
                        ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                        : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        shortcutsConfig.presenterEnabled
                          ? "translate-x-6"
                          : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Mostrar versículo en pantalla
                  </span>
                  <button
                    type="button"
                    onClick={() => setCapturingField("showVerseShortcut")}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                      capturingField === "showVerseShortcut"
                        ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950 dark:text-primary-300"
                        : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    {capturingField === "showVerseShortcut"
                      ? "Presiona tecla..."
                      : formatShortcutLabel(shortcutsConfig.showVerseShortcut)}
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeShortcutsConfig(DEFAULT_SHORTCUTS_CONFIG)
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary-600 dark:text-slate-400 dark:hover:text-primary-400"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restablecer atajos
                  </button>
                </div>
              </div>
            </>
          )}

          {activeSection === "system" && (
            <>
              <div>
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Actualizaciones y respaldo
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Busca actualizaciones de IglesiApp y exporta o importa tu
                  configuración general.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={onOpenUpdates}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-left transition-colors hover:border-primary-400 hover:bg-primary-50/50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-primary-500 dark:hover:bg-primary-950/30"
                >
                  <span className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                      <RefreshCw className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Actualizaciones de IglesiApp
                      </span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Verifica si hay nuevas versiones disponibles
                      </span>
                    </span>
                  </span>
                </button>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Respaldo general de configuración (JSON)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Exporta tu tema, estilos del proyector, imagen o video de
                    fondo y atajos para replicarlos en otro computador.
                  </p>
                </div>

                {backupMessage && (
                  <div
                    className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
                      backupMessage.type === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                    }`}
                  >
                    {backupMessage.text}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handleExportClick}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                  >
                    <FileDown className="h-4 w-4" />
                    Exportar configuración (.json)
                  </button>

                  <button
                    type="button"
                    onClick={handleImportClick}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FileUp className="h-4 w-4" />
                    Importar configuración (.json)
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
