import { useState } from "react";
import {
  Check,
  Download,
  Moon,
  Palette,
  RefreshCw,
  Sun,
  X,
} from "lucide-react";
import {
  PRIMARY_COLOR_OPTIONS,
  PrimaryColorId,
} from "../constants/themes";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  primaryColor: PrimaryColorId;
  onChangePrimaryColor: (color: PrimaryColorId) => void;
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
  onOpenVersions,
  onOpenUpdates,
}: SettingsModalProps) {
  const [showThemePicker, setShowThemePicker] = useState(false);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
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

        <div className="space-y-2.5 p-5">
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
        </div>
      </div>
    </div>
  );
}
