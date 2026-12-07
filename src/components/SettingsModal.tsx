import { useEffect, useState } from "react";
import {
  Check,
  Download,
  Image,
  Keyboard,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import {
  PROJECTOR_BACKGROUND_PRESETS,
  PROJECTOR_FONT_OPTIONS,
} from "../constants/projector";
import { PRIMARY_COLOR_OPTIONS, PrimaryColorId } from "../constants/themes";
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

type CapturingShortcutField =
  | "prevVerseShortcut"
  | "nextVerseShortcut"
  | "showVerseShortcut"
  | null;

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  primaryColor: PrimaryColorId;
  onChangePrimaryColor: (color: PrimaryColorId) => void;
  projectorConfig: ProjectorConfig;
  onChangeProjectorConfig: (next: ProjectorConfig) => void;
  projectorBackgroundImage: string | null;
  onPickBackgroundImage: () => void;
  onClearBackgroundImage: () => void;
  shortcutsConfig: ShortcutsConfig;
  onChangeShortcutsConfig: (next: ShortcutsConfig) => void;
  onOpenVersions: () => void;
  onOpenUpdates: () => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  isDarkMode,
  onToggleDarkMode,
  primaryColor,
  onChangePrimaryColor,
  projectorConfig,
  onChangeProjectorConfig,
  projectorBackgroundImage,
  onPickBackgroundImage,
  onClearBackgroundImage,
  shortcutsConfig,
  onChangeShortcutsConfig,
  onOpenVersions,
  onOpenUpdates,
}: SettingsModalProps) {
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [showProjectorPanel, setShowProjectorPanel] = useState(false);
  const [showShortcutsPanel, setShowShortcutsPanel] = useState(false);
  const [capturingField, setCapturingField] =
    useState<CapturingShortcutField>(null);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [loadingMonitors, setLoadingMonitors] = useState(false);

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
    if (isOpen) {
      loadMonitors();
    } else {
      setCapturingField(null);
    }
  }, [isOpen]);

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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Configuración
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenVersions();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition-colors hover:border-primary-400 hover:bg-primary-50/50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-primary-500 dark:hover:bg-primary-950/30"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                <Download className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Descargar versiones
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Biblias en cualquier idioma para uso sin internet
                </span>
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenUpdates();
            }}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition-colors hover:border-primary-400 hover:bg-primary-50/50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-primary-500 dark:hover:bg-primary-950/30"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                <RefreshCw className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Actualizaciones
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Buscar e instalar nuevas versiones de la app
                </span>
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition-colors hover:border-primary-400 hover:bg-primary-50/50 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-primary-500 dark:hover:bg-primary-950/30"
          >
            <span className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                {isDarkMode ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isDarkMode ? "Modo claro" : "Modo oscuro"}
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  {isDarkMode
                    ? "Actualmente en modo oscuro"
                    : "Actualmente en modo claro"}
                </span>
              </span>
            </span>
          </button>

          <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setShowThemePicker((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:text-primary-600 dark:hover:text-primary-400"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                  <Palette className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Tema
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Color principal de la aplicación
                  </span>
                </span>
              </span>
              <span
                className="h-5 w-5 rounded-full border-2 border-white shadow-sm dark:border-slate-900"
                style={{
                  backgroundColor:
                    PRIMARY_COLOR_OPTIONS.find((c) => c.id === primaryColor)
                      ?.swatchHex ?? "#4f46e5",
                }}
              />
            </button>

            {showThemePicker && (
              <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                <div className="grid grid-cols-3 gap-2">
                  {PRIMARY_COLOR_OPTIONS.map((option) => {
                    const isSelected = option.id === primaryColor;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => onChangePrimaryColor(option.id)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          isSelected
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span
                          className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white"
                          style={{ backgroundColor: option.swatchHex }}
                        >
                          {isSelected && <Check className="h-2.5 w-2.5" />}
                        </span>
                        <span className="truncate">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setShowProjectorPanel((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:text-primary-600 dark:hover:text-primary-400"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                  <Monitor className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Proyección en segunda pantalla
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {projectorConfig.enabled
                      ? "Activa en pantalla externa"
                      : "Configurar proyector, fuente y fondo"}
                  </span>
                </span>
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  projectorConfig.enabled
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                {projectorConfig.enabled ? "Activa" : "Inactiva"}
              </span>
            </button>

            {showProjectorPanel && (
              <div className="space-y-4 border-t border-slate-200 px-4 py-4 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Habilitar proyección
                  </span>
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
                  <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Modo de envío a pantalla
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeProjectorConfig({
                          ...projectorConfig,
                          projectionMode: "click",
                        })
                      }
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                        projectorConfig.projectionMode === "click"
                          ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      Al hacer clic
                      <span className="mt-0.5 block text-[11px] font-normal opacity-75">
                        Proyecta de inmediato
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
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                        projectorConfig.projectionMode === "manual"
                          ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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
                    <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                      <div className="pr-3">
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
                      Detectar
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
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                  <div className="mb-2.5 grid grid-cols-2 gap-2">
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
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                            isSelected
                              ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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
                    <label className="flex items-center justify-between rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <span>Fondo</span>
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
                    <label className="flex items-center justify-between rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <span>Letra</span>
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
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Image className="h-3.5 w-3.5" />
                      {projectorBackgroundImage
                        ? "Cambiar imagen"
                        : "Elegir imagen de fondo"}
                    </button>
                    {projectorBackgroundImage && (
                      <button
                        type="button"
                        onClick={onClearBackgroundImage}
                        aria-label="Quitar imagen de fondo"
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Quitar
                      </button>
                    )}
                  </div>

                  {projectorBackgroundImage && (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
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
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-primary-600 dark:text-slate-400 dark:hover:text-primary-400"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restablecer
                        </button>
                      </div>

                      <label className="block">
                        <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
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
                        <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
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
                        <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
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
                        <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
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

                      <label className="block">
                        <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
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
                  )}
                </div>

                <div
                  style={{
                    backgroundColor: projectorConfig.backgroundColor,
                    color: projectorConfig.textColor,
                    fontFamily: projectorConfig.fontFamily,
                  }}
                  className="relative overflow-hidden rounded-xl border border-slate-300 px-4 py-6 text-center dark:border-slate-700"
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
                  <p className="relative z-10 text-sm font-semibold leading-snug">
                    En el principio creó Dios los cielos y la tierra.
                  </p>
                  <p className="relative z-10 mt-2 text-[11px] font-bold opacity-80">
                    Génesis 1:1
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setShowShortcutsPanel((prev) => !prev)}
              className="flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:text-primary-600 dark:hover:text-primary-400"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                  <Keyboard className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Atajos de teclado y apuntador
                  </span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    Navegación de versículos y comando para proyectar
                  </span>
                </span>
              </span>
            </button>

            {showShortcutsPanel && (
              <div className="space-y-3.5 border-t border-slate-200 px-4 py-4 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Cambiar versículo con teclado
                  </span>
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
                  <div className="space-y-2">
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
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-primary-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        Solo flechas
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        Versículo anterior
                      </span>
                      <button
                        type="button"
                        onClick={() => setCapturingField("prevVerseShortcut")}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                          capturingField === "prevVerseShortcut"
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                            : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        }`}
                      >
                        {capturingField === "prevVerseShortcut"
                          ? "Presiona tecla..."
                          : formatShortcutLabel(
                              shortcutsConfig.prevVerseShortcut
                            )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        Versículo siguiente
                      </span>
                      <button
                        type="button"
                        onClick={() => setCapturingField("nextVerseShortcut")}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                          capturingField === "nextVerseShortcut"
                            ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                            : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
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

                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Usar apuntador de presentaciones
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Permite avanzar y retroceder con RePág / AvPág
                    </span>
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

                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Mostrar versículo en pantalla
                  </span>
                  <button
                    type="button"
                    onClick={() => setCapturingField("showVerseShortcut")}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                      capturingField === "showVerseShortcut"
                        ? "border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-300"
                        : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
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
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-primary-600 dark:text-slate-400 dark:hover:text-primary-400"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restablecer atajos
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
