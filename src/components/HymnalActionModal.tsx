import { useEffect, useMemo, useState } from "react";
import {
  ListPlus,
  Plus,
  Star,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import {
  AudioTrackMode,
  FavoriteHymnItem,
  formatTimeMs,
  HymnEntry,
  HymnPlaylist,
  SlideCue,
} from "../services/hymnalService";
import { CustomSelect } from "./CustomSelect";

function getSlidePreviewText(slide: SlideCue): string {
  const raw = slide.lines.length > 0 ? slide.lines.join(" ") : slide.text;
  return raw.replace(/\s+/g, " ").trim();
}

export interface ScheduledStopTarget {
  timeMs: number;
  fadeEnabled: boolean;
  fadeDurationMs: number;
}

function parseTimeInputToMs(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(",", ".");
  const parts = normalized.split(":");
  if (parts.length === 1) {
    if (!/^\d+(\.\d+)?$/.test(parts[0])) return null;
    const seconds = Number(parts[0]);
    if (!Number.isFinite(seconds) || seconds < 0) return null;
    return Math.round(seconds * 1000);
  }
  if (parts.length === 2) {
    if (!/^\d+$/.test(parts[0]) || !/^\d+(\.\d+)?$/.test(parts[1])) return null;
    const minutes = Number(parts[0]);
    const seconds = Number(parts[1]);
    if (
      !Number.isFinite(minutes) ||
      !Number.isFinite(seconds) ||
      minutes < 0 ||
      seconds < 0 ||
      seconds >= 60
    ) {
      return null;
    }
    return Math.round((minutes * 60 + seconds) * 1000);
  }
  return null;
}

function formatMsToTimeInput(ms: number): string {
  const totalSeconds = Math.max(0, ms) / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  const rounded = Math.round(seconds * 10) / 10;
  const secIsInt = Math.abs(rounded - Math.round(rounded)) < 0.001;
  const secText = secIsInt
    ? String(Math.round(rounded)).padStart(2, "0")
    : rounded.toFixed(1).padStart(4, "0");
  return `${String(minutes).padStart(2, "0")}:${secText}`;
}

function clampStopMs(value: number, maxMs: number | null): number {
  if (maxMs !== null && Number.isFinite(maxMs) && maxMs > 0) {
    return Math.min(Math.max(0, Math.round(value)), Math.round(maxMs));
  }
  return Math.max(0, Math.round(value));
}

interface ScheduledStopPreferencePromptProps {
  stopTarget: ScheduledStopTarget;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ScheduledStopPreferencePrompt({
  stopTarget,
  checked,
  onChange,
}: ScheduledStopPreferencePromptProps) {
  const timeLabel = formatTimeMs(stopTarget.timeMs);
  return (
    <div className="rounded-xl border border-primary-200 bg-primary-50/60 p-3.5 dark:border-primary-900/70 dark:bg-primary-950/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Timer className="mt-0.5 h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" />
          <div>
            <p className="text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100">
              ¿Quieres que este himno se detenga siempre en {timeLabel}?
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {checked
                ? `Sí, se detendrá en ${timeLabel}${stopTarget.fadeEnabled ? " con desvanecimiento." : "."}`
                : "No, se reproducirá el himno completo."}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={`Detener siempre en ${timeLabel}`}
          onClick={() => onChange(!checked)}
          className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
            checked
              ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
              : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              checked ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
    </div>
  );
}

interface FavoriteModalProps {
  hymn: HymnEntry;
  existingFavorite: FavoriteHymnItem | null;
  defaultTrackMode: AudioTrackMode;
  defaultVariantIndex: number;
  currentStopTarget?: ScheduledStopTarget | null;
  onSave: (
    trackMode: AudioTrackMode,
    variantIndex: number,
    stopTarget: ScheduledStopTarget | null
  ) => void;
  onRemove?: () => void;
  onClose: () => void;
}

export function FavoriteModal({
  hymn,
  existingFavorite,
  defaultTrackMode,
  defaultVariantIndex,
  currentStopTarget,
  onSave,
  onRemove,
  onClose,
}: FavoriteModalProps) {
  const [selectedMode, setSelectedMode] = useState<AudioTrackMode>(
    existingFavorite?.trackMode ?? defaultTrackMode
  );
  const [selectedVariant, setSelectedVariant] = useState<number>(
    existingFavorite?.variantIndex ?? defaultVariantIndex
  );

  const candidateStopTarget = useMemo<ScheduledStopTarget | null>(() => {
    if (currentStopTarget) return currentStopTarget;
    if (typeof existingFavorite?.stopAtMs === "number") {
      return {
        timeMs: existingFavorite.stopAtMs,
        fadeEnabled: Boolean(existingFavorite.stopFadeEnabled),
        fadeDurationMs: existingFavorite.stopFadeDurationMs ?? 2000,
      };
    }
    return null;
  }, [currentStopTarget, existingFavorite]);

  const [saveScheduledStop, setSaveScheduledStop] = useState<boolean>(() =>
    Boolean(candidateStopTarget)
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  const variants = hymn.audio.variants ?? [];
  const hasSung = Boolean(hymn.audio.sung);
  const hasInstrumental = Boolean(hymn.audio.instrumental);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="favorite-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300">
              <Star className="h-4 w-4 fill-current" />
            </span>
            <div className="min-w-0">
              <h2
                id="favorite-modal-title"
                className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                {existingFavorite ? "Editar himno favorito" : "Añadir a favoritos"}
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                #{hymn.paddedNumber} · {hymn.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pista a guardar
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!hasSung}
                onClick={() => setSelectedMode("sung")}
                className={`rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-colors disabled:opacity-40 ${
                  selectedMode === "sung"
                    ? "border-primary-500 bg-primary-50 text-primary-700 ring-2 ring-primary-500/20 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                Cantado
                <span className="mt-0.5 block text-[11px] font-normal opacity-75">
                  Con voz y acompañamiento
                </span>
              </button>
              <button
                type="button"
                disabled={!hasInstrumental}
                onClick={() => setSelectedMode("instrumental")}
                className={`rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-colors disabled:opacity-40 ${
                  selectedMode === "instrumental"
                    ? "border-primary-500 bg-primary-50 text-primary-700 ring-2 ring-primary-500/20 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                Instrumental
                <span className="mt-0.5 block text-[11px] font-normal opacity-75">
                  Solo pista musical
                </span>
              </button>
            </div>
          </div>

          {variants.length > 0 && (
            <div>
              <label
                htmlFor="favorite-variant-select"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Variante
              </label>
              <CustomSelect
                id="favorite-variant-select"
                value={String(selectedVariant)}
                options={[
                  { value: "-1", label: "Amenes (Principal)" },
                  ...variants.map((variant, idx) => ({
                    value: String(idx),
                    label: variant.label,
                  })),
                ]}
                onChange={(nextValue) => setSelectedVariant(Number(nextValue))}
                ariaLabel="Variante"
              />
            </div>
          )}

          {candidateStopTarget && (
            <ScheduledStopPreferencePrompt
              stopTarget={candidateStopTarget}
              checked={saveScheduledStop}
              onChange={setSaveScheduledStop}
            />
          )}
        </div>

        <div className="mt-6 flex items-center justify-between gap-2">
          {existingFavorite && onRemove ? (
            <button
              type="button"
              onClick={onRemove}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/70"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Quitar
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() =>
                onSave(
                  selectedMode,
                  selectedVariant,
                  candidateStopTarget && saveScheduledStop ? candidateStopTarget : null
                )
              }
              className="rounded-xl bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
            >
              {existingFavorite ? "Guardar cambios" : "Guardar en favoritos"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AddToPlaylistModalProps {
  hymn: HymnEntry;
  playlists: HymnPlaylist[];
  defaultPlaylistId?: string | null;
  defaultTrackMode: AudioTrackMode;
  defaultVariantIndex: number;
  currentStopTarget?: ScheduledStopTarget | null;
  onAdd: (
    playlistId: string,
    trackMode: AudioTrackMode,
    variantIndex: number,
    stopTarget: ScheduledStopTarget | null
  ) => void;
  onCreatePlaylistAndAdd: (
    playlistName: string,
    trackMode: AudioTrackMode,
    variantIndex: number,
    stopTarget: ScheduledStopTarget | null
  ) => void;
  onClose: () => void;
}

export function AddToPlaylistModal({
  hymn,
  playlists,
  defaultPlaylistId,
  defaultTrackMode,
  defaultVariantIndex,
  currentStopTarget,
  onAdd,
  onCreatePlaylistAndAdd,
  onClose,
}: AddToPlaylistModalProps) {
  const [creatingNew, setCreatingNew] = useState(playlists.length === 0);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string>(
    defaultPlaylistId && playlists.some((pl) => pl.id === defaultPlaylistId)
      ? defaultPlaylistId
      : (playlists[0]?.id ?? "")
  );
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [selectedMode, setSelectedMode] =
    useState<AudioTrackMode>(defaultTrackMode);
  const [selectedVariant, setSelectedVariant] =
    useState<number>(defaultVariantIndex);

  const candidateStopTarget = currentStopTarget ?? null;
  const [saveScheduledStop, setSaveScheduledStop] = useState<boolean>(() =>
    Boolean(candidateStopTarget)
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  const variants = hymn.audio.variants ?? [];
  const hasSung = Boolean(hymn.audio.sung);
  const hasInstrumental = Boolean(hymn.audio.instrumental);

  function handleConfirm() {
    const resolvedStop =
      candidateStopTarget && saveScheduledStop ? candidateStopTarget : null;
    if (creatingNew) {
      const trimmed = newPlaylistName.trim();
      if (!trimmed) return;
      onCreatePlaylistAndAdd(trimmed, selectedMode, selectedVariant, resolvedStop);
      return;
    }
    if (!selectedPlaylistId) return;
    onAdd(selectedPlaylistId, selectedMode, selectedVariant, resolvedStop);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="playlist-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
              <ListPlus className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="playlist-modal-title"
                className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Añadir a lista de reproducción
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                #{hymn.paddedNumber} · {hymn.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor={creatingNew ? "new-playlist-name-input" : "playlist-select"}
                className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                {creatingNew ? "Nombre de la nueva lista" : "Seleccionar lista"}
              </label>
              {playlists.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCreatingNew((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:underline dark:text-primary-400"
                >
                  <Plus className="h-3 w-3" />
                  {creatingNew ? "Usar lista existente" : "Crear nueva lista"}
                </button>
              )}
            </div>

            {creatingNew ? (
              <input
                id="new-playlist-name-input"
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleConfirm();
                  }
                }}
                autoFocus
                placeholder=""
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
              />
            ) : (
              <CustomSelect
                id="playlist-select"
                value={selectedPlaylistId}
                options={playlists.map((pl) => ({
                  value: pl.id,
                  label: `${pl.name} (${pl.items.length})`,
                }))}
                onChange={setSelectedPlaylistId}
                ariaLabel="Seleccionar lista"
              />
            )}
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pista a guardar
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!hasSung}
                onClick={() => setSelectedMode("sung")}
                className={`rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-colors disabled:opacity-40 ${
                  selectedMode === "sung"
                    ? "border-primary-500 bg-primary-50 text-primary-700 ring-2 ring-primary-500/20 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                Cantado
                <span className="mt-0.5 block text-[11px] font-normal opacity-75">
                  Con voz y acompañamiento
                </span>
              </button>
              <button
                type="button"
                disabled={!hasInstrumental}
                onClick={() => setSelectedMode("instrumental")}
                className={`rounded-xl border px-3.5 py-3 text-left text-xs font-semibold transition-colors disabled:opacity-40 ${
                  selectedMode === "instrumental"
                    ? "border-primary-500 bg-primary-50 text-primary-700 ring-2 ring-primary-500/20 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                }`}
              >
                Instrumental
                <span className="mt-0.5 block text-[11px] font-normal opacity-75">
                  Solo pista musical
                </span>
              </button>
            </div>
          </div>

          {variants.length > 0 && (
            <div>
              <label
                htmlFor="playlist-variant-select"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Variante
              </label>
              <CustomSelect
                id="playlist-variant-select"
                value={String(selectedVariant)}
                options={[
                  { value: "-1", label: "Amenes (Principal)" },
                  ...variants.map((variant, idx) => ({
                    value: String(idx),
                    label: variant.label,
                  })),
                ]}
                onChange={(nextValue) => setSelectedVariant(Number(nextValue))}
                ariaLabel="Variante"
              />
            </div>
          )}

          {candidateStopTarget && (
            <ScheduledStopPreferencePrompt
              stopTarget={candidateStopTarget}
              checked={saveScheduledStop}
              onChange={setSaveScheduledStop}
            />
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={creatingNew ? !newPlaylistName.trim() : !selectedPlaylistId}
            onClick={handleConfirm}
            className="rounded-xl bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
          >
            Añadir a la lista
          </button>
        </div>
      </div>
    </div>
  );
}

interface ScheduledStopModalProps {
  hymn: HymnEntry;
  currentTimeMs: number;
  totalDurationMs: number | null;
  currentStopTarget: ScheduledStopTarget | null;
  onApply: (target: ScheduledStopTarget | null) => void;
  onClose: () => void;
}

export function ScheduledStopModal({
  hymn,
  currentTimeMs,
  totalDurationMs,
  currentStopTarget,
  onApply,
  onClose,
}: ScheduledStopModalProps) {
  const initialTimeMs = clampStopMs(
    currentStopTarget?.timeMs ?? currentTimeMs,
    totalDurationMs
  );
  const [timeInput, setTimeInput] = useState<string>(() =>
    formatMsToTimeInput(initialTimeMs)
  );
  const [fadeEnabled, setFadeEnabled] = useState<boolean>(
    currentStopTarget?.fadeEnabled ?? true
  );
  const [fadeDurationMs, setFadeDurationMs] = useState<number>(
    currentStopTarget?.fadeDurationMs ?? 2000
  );
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  const parsedMs = parseTimeInputToMs(timeInput);
  const resolvedMs = parsedMs === null ? null : clampStopMs(parsedMs, totalDurationMs);

  function handleApply() {
    if (resolvedMs === null) {
      setInputError("Ingresa un tiempo válido (mm:ss o segundos).");
      return;
    }
    onApply({ timeMs: resolvedMs, fadeEnabled, fadeDurationMs });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="scheduled-stop-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300">
              <Timer className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="scheduled-stop-modal-title"
                className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Programar parada
              </h2>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                #{hymn.paddedNumber} · {hymn.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Elige el momento exacto en que se detendrá la reproducción. No depende de las diapositivas.
        </p>

        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="scheduled-stop-time"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Momento de parada
            </label>
            <div className="flex items-center gap-2">
              <input
                id="scheduled-stop-time"
                type="text"
                value={timeInput}
                onChange={(e) => {
                  setTimeInput(e.target.value);
                  setInputError(null);
                }}
                placeholder=""
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold tabular-nums text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => {
                  setTimeInput(formatMsToTimeInput(clampStopMs(currentTimeMs, totalDurationMs)));
                  setInputError(null);
                }}
                className="shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Usar tiempo actual
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span>Formato: mm:ss o mm:ss.s</span>
              <span className="tabular-nums">
                Actual: {formatTimeMs(currentTimeMs)}
                {totalDurationMs !== null ? ` / ${formatTimeMs(totalDurationMs)}` : ""}
              </span>
            </div>
            {inputError && (
              <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                {inputError}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Desvanecer audio al detener
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Baja el volumen suavemente antes de detener la reproducción.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={fadeEnabled}
                aria-label="Desvanecer audio al detener"
                onClick={() => setFadeEnabled((v) => !v)}
                className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  fadeEnabled
                    ? "bg-primary-600 hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
                    : "bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    fadeEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
            {fadeEnabled && (
              <div className="mt-3">
                <label
                  htmlFor="scheduled-stop-fade-duration"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  Duración del desvanecimiento
                </label>
                <select
                  id="scheduled-stop-fade-duration"
                  value={String(fadeDurationMs)}
                  onChange={(e) => setFadeDurationMs(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-primary-400"
                >
                  <option value="1000">1 segundo</option>
                  <option value="1500">1.5 segundos</option>
                  <option value="2000">2 segundos</option>
                  <option value="3000">3 segundos</option>
                </select>
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Atajos rápidos (opcional)
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTimeInput(formatMsToTimeInput(clampStopMs(currentTimeMs, totalDurationMs)));
                  setInputError(null);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Momento actual
              </button>
              {totalDurationMs !== null && totalDurationMs > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTimeInput(formatMsToTimeInput(Math.max(0, totalDurationMs - 2000)));
                    setInputError(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  2 s antes del final
                </button>
              )}
              {hymn.slides
                .filter((slide) => (slide.endMs ?? null) !== null)
                .slice(0, 6)
                .map((slide) => (
                  <button
                    key={slide.index}
                    type="button"
                    onClick={() => {
                      const endMs = slide.endMs ?? null;
                      if (endMs === null) return;
                      setTimeInput(formatMsToTimeInput(clampStopMs(endMs, totalDurationMs)));
                      setInputError(null);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    title={getSlidePreviewText(slide) || slide.label}
                  >
                    Fin {slide.label}
                  </button>
                ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onApply(null)}
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/70"
          >
            Quitar parada
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="rounded-xl bg-primary-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 dark:bg-primary-500 dark:hover:bg-primary-400"
            >
              Guardar parada
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
