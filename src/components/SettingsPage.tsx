import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  ArrowLeft,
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
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
  Wrench,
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
  AudioTrackMode,
  clearHymnalAudioFolder,
  fetchHymnalAudioFolders,
  HymnalAudioFoldersStatus,
  HymnalConfig,
  setHymnalAudioFolder,
} from "../services/hymnalService";
import {
  fetchAvailableMonitors,
  MonitorInfo,
} from "../services/projectorService";
import {
  DEFAULT_SHORTCUTS_CONFIG,
  eventToShortcutString,
  formatShortcutLabel,
  ShortcutsConfig,
} from "../utils/shortcuts";

export type ProjectionTriggerMode = "click" | "manual";

export interface ProjectorConfig {
  enabled: boolean;
  monitorIndex: number;
  backgroundColor: string;
  textColor: string;
  fontFamily: string;
  projectionMode: ProjectionTriggerMode;
  autoProjectOnNavigate: boolean;
  bgBlur: number;
  bgBrightness: number;
  bgContrast: number;
  bgSaturate: number;
  bgOverlayOpacity: number;
}

export type SettingsSection =
  | "appearance"
  | "projector"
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
  onPickBackgroundImage: () => void;
  onClearBackgroundImage: () => void;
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
  onPickBackgroundImage,
  onClearBackgroundImage,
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
  const [backupMessage, setBackupMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (initialSection) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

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

  async function handlePickAudioFolder(trackType: AudioTrackMode) {
    setAudioFolderError(null);
    setLoadingAudioFolders(true);
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title:
          trackType === "sung"
            ? "Seleccionar carpeta de audios cantados"
            : "Seleccionar carpeta de audios instrumentales",
      });
      if (typeof selected !== "string") return;
      const updated = await setHymnalAudioFolder(trackType, selected);
      setAudioFolders(updated);
      onHymnalAudioFoldersChanged?.();
    } catch (err) {
      setAudioFolderError(String(err));
    } finally {
      setLoadingAudioFolders(false);
    }
  }

  async function handleClearAudioFolder(trackType: AudioTrackMode) {
    setAudioFolderError(null);
    setLoadingAudioFolders(true);
    try {
      const updated = await clearHymnalAudioFolder(trackType);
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

  const primarySwatches = PRIMARY_COLOR_OPTIONS.filter(
    (item) => item.group === "primary"
  );
  const secondarySwatches = PRIMARY_COLOR_OPTIONS.filter(
    (item) => item.group === "secondary"
  );

  const navItems: { id: SettingsSection; label: string; icon: typeof Palette }[] =
    [
      { id: "appearance", label: "Apariencia y tema", icon: Palette },
      { id: "projector", label: "Segunda pantalla", icon: Monitor },
      { id: "hymnal", label: "Himnos", icon: Music },
      { id: "shortcuts", label: "Atajos y apuntador", icon: Keyboard },
      { id: "system", label: "Biblias y respaldo", icon: Wrench },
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

        <h1 className="mb-3 px-2 text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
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
                    ? "bg-primary-600 text-white shadow-xs dark:bg-primary-500"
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
                        ? "bg-primary-600 dark:bg-primary-500"
                        : "bg-slate-300 dark:bg-slate-700"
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
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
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
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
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
                  Proyección en segunda pantalla
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Configura el monitor del proyector, tipografía, fondo y
                  comportamiento de envío.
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
                        ? "bg-primary-600 dark:bg-primary-500"
                        : "bg-slate-300 dark:bg-slate-700"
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
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline dark:text-primary-400"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${loadingMonitors ? "animate-spin" : ""}`}
                      />
                      Detectar pantallas
                    </button>
                  </div>
                  <select
                    id="projector-monitor-select"
                    value={projectorConfig.monitorIndex}
                    onChange={(e) =>
                      onChangeProjectorConfig({
                        ...projectorConfig,
                        monitorIndex: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-xs focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                  >
                    {monitors.length === 0 ? (
                      <option value={0}>Pantalla 1</option>
                    ) : (
                      monitors.map((monitor) => (
                        <option key={monitor.index} value={monitor.index}>
                          Pantalla {monitor.index + 1} — {monitor.width}×
                          {monitor.height}
                          {monitor.is_primary ? " (Principal)" : ""}
                        </option>
                      ))
                    )}
                  </select>
                </div>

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
                            ? "bg-primary-600 dark:bg-primary-500"
                            : "bg-slate-300 dark:bg-slate-700"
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
                  <label
                    htmlFor="projector-font-select"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Tipo de letra
                  </label>
                  <select
                    id="projector-font-select"
                    value={projectorConfig.fontFamily}
                    onChange={(e) =>
                      onChangeProjectorConfig({
                        ...projectorConfig,
                        fontFamily: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-xs focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                  >
                    {PROJECTOR_FONT_OPTIONS.map((font) => (
                      <option key={font.id} value={font.cssFamily}>
                        {font.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Fondo y color de letra
                  </span>
                  <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {PROJECTOR_BACKGROUND_PRESETS.map((preset) => {
                      const isSelected =
                        projectorConfig.backgroundColor.toLowerCase() ===
                          preset.backgroundColor.toLowerCase() &&
                        projectorConfig.textColor.toLowerCase() ===
                          preset.textColor.toLowerCase();
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onChangeProjectorConfig({
                              ...projectorConfig,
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
                        value={projectorConfig.backgroundColor}
                        onChange={(e) =>
                          onChangeProjectorConfig({
                            ...projectorConfig,
                            backgroundColor: e.target.value,
                          })
                        }
                        className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                      <span>Color de letra</span>
                      <input
                        type="color"
                        value={projectorConfig.textColor}
                        onChange={(e) =>
                          onChangeProjectorConfig({
                            ...projectorConfig,
                            textColor: e.target.value,
                          })
                        }
                        className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Imagen de fondo
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onPickBackgroundImage}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Image className="h-4 w-4" />
                      {projectorBackgroundImage
                        ? "Cambiar imagen de fondo"
                        : "Elegir imagen de fondo"}
                    </button>
                    {projectorBackgroundImage && (
                      <button
                        type="button"
                        onClick={onClearBackgroundImage}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                        Quitar
                      </button>
                    )}
                  </div>

                  {projectorBackgroundImage && (
                    <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Filtros de imagen
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeProjectorConfig({
                              ...projectorConfig,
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
                            <span>{projectorConfig.bgBlur}px</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={24}
                            step={1}
                            value={projectorConfig.bgBlur}
                            onChange={(e) =>
                              onChangeProjectorConfig({
                                ...projectorConfig,
                                bgBlur: Number(e.target.value),
                              })
                            }
                            className="w-full accent-primary-600"
                          />
                        </label>

                        <label className="block">
                          <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                            <span>Brillo</span>
                            <span>{projectorConfig.bgBrightness}%</span>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={160}
                            step={5}
                            value={projectorConfig.bgBrightness}
                            onChange={(e) =>
                              onChangeProjectorConfig({
                                ...projectorConfig,
                                bgBrightness: Number(e.target.value),
                              })
                            }
                            className="w-full accent-primary-600"
                          />
                        </label>

                        <label className="block">
                          <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                            <span>Contraste</span>
                            <span>{projectorConfig.bgContrast}%</span>
                          </div>
                          <input
                            type="range"
                            min={50}
                            max={160}
                            step={5}
                            value={projectorConfig.bgContrast}
                            onChange={(e) =>
                              onChangeProjectorConfig({
                                ...projectorConfig,
                                bgContrast: Number(e.target.value),
                              })
                            }
                            className="w-full accent-primary-600"
                          />
                        </label>

                        <label className="block">
                          <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                            <span>Saturación</span>
                            <span>{projectorConfig.bgSaturate}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={200}
                            step={5}
                            value={projectorConfig.bgSaturate}
                            onChange={(e) =>
                              onChangeProjectorConfig({
                                ...projectorConfig,
                                bgSaturate: Number(e.target.value),
                              })
                            }
                            className="w-full accent-primary-600"
                          />
                        </label>

                        <label className="block sm:col-span-2">
                          <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                            <span>Oscurecimiento</span>
                            <span>{projectorConfig.bgOverlayOpacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={85}
                            step={5}
                            value={projectorConfig.bgOverlayOpacity}
                            onChange={(e) =>
                              onChangeProjectorConfig({
                                ...projectorConfig,
                                bgOverlayOpacity: Number(e.target.value),
                              })
                            }
                            className="w-full accent-primary-600"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  style={{
                    backgroundColor: projectorConfig.backgroundColor,
                    color: projectorConfig.textColor,
                    fontFamily: projectorConfig.fontFamily,
                  }}
                  className="relative overflow-hidden rounded-2xl border border-slate-300 px-8 py-10 text-center dark:border-slate-700"
                >
                  {projectorBackgroundImage && (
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
                        className="pointer-events-none absolute inset-0"
                      />
                    </>
                  )}
                  <p className="relative z-10 text-lg font-semibold leading-snug">
                    En el principio creó Dios los cielos y la tierra.
                  </p>
                  <p className="relative z-10 mt-3 text-xs font-bold opacity-80">
                    Génesis 1:1
                  </p>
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
                  Configura las carpetas locales de audio y el comportamiento
                  del proyector al reproducir o finalizar un himno.
                </p>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Carpetas de audio (sin rutas fijas)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Selecciona manualmente las carpetas donde guardas los
                    archivos .mp3 cantados e instrumentales en este equipo.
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
                        trackType: "sung" as AudioTrackMode,
                        title: "Audios cantados",
                        description:
                          "Archivos .mp3 con voz y acompañamiento del himnario",
                        dir: audioFolders?.sung_dir ?? null,
                        isValid: Boolean(audioFolders?.sung_valid),
                        mp3Count: audioFolders?.sung_mp3_count ?? 0,
                      },
                      {
                        trackType: "instrumental" as AudioTrackMode,
                        title: "Audios instrumentales",
                        description:
                          "Archivos .mp3 solo instrumentales para acompañar el canto",
                        dir: audioFolders?.instrumental_dir ?? null,
                        isValid: Boolean(audioFolders?.instrumental_valid),
                        mp3Count: audioFolders?.instrumental_mp3_count ?? 0,
                      },
                    ] as const
                  ).map((item) => (
                    <div
                      key={item.trackType}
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
                              {item.mp3Count}{" "}
                              {item.mp3Count === 1
                                ? "archivo .mp3"
                                : "archivos .mp3"}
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

                      {item.dir && item.isValid && item.mp3Count === 0 && (
                        <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                          La carpeta es accesible, pero no contiene archivos .mp3
                          en su nivel principal.
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={loadingAudioFolders}
                          onClick={() => handlePickAudioFolder(item.trackType)}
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
                              handleClearAudioFolder(item.trackType)
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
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
                        ? "bg-primary-600 dark:bg-primary-500"
                        : "bg-slate-300 dark:bg-slate-700"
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
                        ? "bg-primary-600 dark:bg-primary-500"
                        : "bg-slate-300 dark:bg-slate-700"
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
                        ? "bg-primary-600 dark:bg-primary-500"
                        : "bg-slate-300 dark:bg-slate-700"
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
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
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
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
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
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                            : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                            : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                        ? "bg-primary-600 dark:bg-primary-500"
                        : "bg-slate-300 dark:bg-slate-700"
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
                        ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                        : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                  Biblias, actualizaciones y respaldo
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Administra las versiones descargadas, busca actualizaciones y
                  exporta o importa tu configuración.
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
                    <select
                      id="default-bible-select"
                      value={
                        installedVersions.some(
                          (v) => v.id === defaultBibleVersionId
                        )
                          ? defaultBibleVersionId
                          : installedVersions[0].id
                      }
                      onChange={(e) =>
                        onChangeDefaultBibleVersionId(e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-xs focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                    >
                      {installedVersions.map((version) => (
                        <option key={version.id} value={version.id}>
                          {version.id} — {version.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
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
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Respaldo de configuración (JSON)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Exporta tu tema, estilos del proyector, imagen de fondo y
                    atajos para replicarlos en otro computador.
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
