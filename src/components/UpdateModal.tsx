import { useEffect, useState } from "react";
import { check, Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";

interface UpdateModalProps {
  isOpen: boolean;
  initialUpdate?: Update | null;
  onUpdateFound?: (update: Update | null) => void;
  onClose: () => void;
}

export function parseReleaseNotesLines(body?: string | null): string[] {
  if (!body) return [];
  return body
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean);
}

export function UpdateModal({
  isOpen,
  initialUpdate = null,
  onUpdateFound,
  onClose,
}: UpdateModalProps) {
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(
    initialUpdate
  );
  const [upToDate, setUpToDate] = useState(false);
  const [progressPercent, setProgressPercent] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialUpdate) {
      setAvailableUpdate(initialUpdate);
      setUpToDate(false);
    }
  }, [initialUpdate]);

  if (!isOpen) return null;

  const noteLines = parseReleaseNotesLines(availableUpdate?.body);

  async function handleCheckUpdates() {
    setChecking(true);
    setErrorMessage(null);
    setUpToDate(false);
    setAvailableUpdate(null);
    try {
      const update = await check();
      if (update) {
        setAvailableUpdate(update);
        onUpdateFound?.(update);
      } else {
        setUpToDate(true);
        onUpdateFound?.(null);
      }
    } catch (err) {
      setErrorMessage(String(err));
    } finally {
      setChecking(false);
    }
  }

  async function handleInstallUpdate() {
    if (!availableUpdate) return;
    setInstalling(true);
    setErrorMessage(null);
    setProgressPercent(0);

    let totalBytes = 0;
    let downloadedBytes = 0;

    try {
      await availableUpdate.downloadAndInstall((event) => {
        if (event.event === "Started") {
          totalBytes = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloadedBytes += event.data.chunkLength;
          if (totalBytes > 0) {
            setProgressPercent(
              Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
            );
          }
        } else if (event.event === "Finished") {
          setProgressPercent(100);
        }
      });
      await relaunch();
    } catch (err) {
      setErrorMessage(String(err));
      setInstalling(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Actualizaciones
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Verifica si existe una nueva versión de IglesiApp disponible para
            descargar e instalar.
          </p>

          {errorMessage && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {errorMessage}
            </div>
          )}

          {upToDate && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Ya tienes la última versión instalada.
            </div>
          )}

          {availableUpdate && (
            <div className="space-y-3 rounded-xl border border-primary-200 bg-primary-50/70 p-4 dark:border-primary-900/60 dark:bg-primary-950/40">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary-600 dark:text-primary-400" />
                <span className="text-sm font-bold text-primary-900 dark:text-primary-200">
                  Nueva versión v{availableUpdate.version} disponible
                </span>
              </div>

              {noteLines.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    Novedades de esta versión
                  </p>
                  <ul className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                    {noteLines.map((line, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500 dark:bg-primary-400" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {installing && progressPercent !== null && (
                <div className="space-y-1">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full bg-primary-600 transition-all dark:bg-primary-400"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                  <p className="text-right text-xs font-medium text-slate-600 dark:text-slate-400">
                    {progressPercent}%
                  </p>
                </div>
              )}

              <button
                type="button"
                disabled={installing}
                onClick={handleInstallUpdate}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50 dark:bg-primary-500 dark:hover:bg-primary-400"
              >
                {installing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Instalando y reiniciando...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Descargar e instalar
                  </>
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={checking || installing}
            onClick={handleCheckUpdates}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            {checking ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Buscando actualizaciones...
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" />
                Buscar actualizaciones
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
