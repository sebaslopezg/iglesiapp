import { useEffect, useState } from "react";
import {
  Check,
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
  hasReliableSlideTimings,
  HymnEntry,
  HymnPlaylist,
  SlideCue,
} from "../services/hymnalService";
import { CustomSelect } from "./CustomSelect";

function getSlidePreviewText(slide: SlideCue): string {
  const raw = slide.lines.length > 0 ? slide.lines.join(" ") : slide.text;
  return raw.replace(/\s+/g, " ").trim();
}

function findStopTargetSlide(
  hymn: HymnEntry,
  stopAtSlideIndex: number | null | undefined
): SlideCue | null {
  if (stopAtSlideIndex === null || stopAtSlideIndex === undefined) {
    return null;
  }
  return (
    hymn.slides.find((slide) => slide.index === stopAtSlideIndex) ??
    hymn.slides[stopAtSlideIndex - 1] ??
    null
  );
}

interface ScheduledStopPreferencePromptProps {
  stopAtSlideIndex: number;
  slideLabel: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ScheduledStopPreferencePrompt({
  stopAtSlideIndex,
  slideLabel,
  checked,
  onChange,
}: ScheduledStopPreferencePromptProps) {
  return (
    <div className="rounded-xl border border-primary-200 bg-primary-50/60 p-3.5 dark:border-primary-900/70 dark:bg-primary-950/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Timer className="mt-0.5 h-4 w-4 shrink-0 text-primary-600 dark:text-primary-400" />
          <div>
            <p className="text-xs font-semibold leading-snug text-slate-900 dark:text-slate-100">
              ¿Quieres que este himno se detenga siempre al finalizar{" "}
              {slideLabel} (diap. {stopAtSlideIndex})?
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {checked
                ? `Sí, se detendrá al finalizar ${slideLabel}.`
                : "No, se reproducirá el himno completo."}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={`Detener siempre al finalizar ${slideLabel}`}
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
  currentStopAtSlideIndex?: number | null;
  onSave: (
    trackMode: AudioTrackMode,
    variantIndex: number,
    stopAtSlideIndex: number | null
  ) => void;
  onRemove?: () => void;
  onClose: () => void;
}

export function FavoriteModal({
  hymn,
  existingFavorite,
  defaultTrackMode,
  defaultVariantIndex,
  currentStopAtSlideIndex,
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

  const candidateStopIndex =
    currentStopAtSlideIndex ?? existingFavorite?.stopAtSlideIndex ?? null;
  const stopTargetSlide = findStopTargetSlide(hymn, candidateStopIndex);
  const [saveScheduledStop, setSaveScheduledStop] = useState<boolean>(() =>
    Boolean(candidateStopIndex !== null && stopTargetSlide)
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
                {existingFavorite
                  ? "Editar himno favorito"
                  : "Añadir a favoritos"}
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

          {candidateStopIndex !== null && stopTargetSlide && (
            <ScheduledStopPreferencePrompt
              stopAtSlideIndex={candidateStopIndex}
              slideLabel={stopTargetSlide.label}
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
                  candidateStopIndex !== null &&
                    stopTargetSlide &&
                    saveScheduledStop
                    ? candidateStopIndex
                    : null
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
  currentStopAtSlideIndex?: number | null;
  onAdd: (
    playlistId: string,
    trackMode: AudioTrackMode,
    variantIndex: number,
    stopAtSlideIndex: number | null
  ) => void;
  onCreatePlaylistAndAdd: (
    playlistName: string,
    trackMode: AudioTrackMode,
    variantIndex: number,
    stopAtSlideIndex: number | null
  ) => void;
  onClose: () => void;
}

export function AddToPlaylistModal({
  hymn,
  playlists,
  defaultPlaylistId,
  defaultTrackMode,
  defaultVariantIndex,
  currentStopAtSlideIndex,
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

  const candidateStopIndex = currentStopAtSlideIndex ?? null;
  const stopTargetSlide = findStopTargetSlide(hymn, candidateStopIndex);
  const [saveScheduledStop, setSaveScheduledStop] = useState<boolean>(() =>
    Boolean(candidateStopIndex !== null && stopTargetSlide)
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
      candidateStopIndex !== null && stopTargetSlide && saveScheduledStop
        ? candidateStopIndex
        : null;
    if (creatingNew) {
      const trimmed = newPlaylistName.trim();
      if (!trimmed) return;
      onCreatePlaylistAndAdd(
        trimmed,
        selectedMode,
        selectedVariant,
        resolvedStop
      );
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
                htmlFor={
                  creatingNew ? "new-playlist-name-input" : "playlist-select"
                }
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

          {candidateStopIndex !== null && stopTargetSlide && (
            <ScheduledStopPreferencePrompt
              stopAtSlideIndex={candidateStopIndex}
              slideLabel={stopTargetSlide.label}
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
  currentStopAtSlideIndex: number | null;
  onSelectStop: (stopAtSlideIndex: number | null) => void;
  onClose: () => void;
}

export function ScheduledStopModal({
  hymn,
  currentStopAtSlideIndex,
  onSelectStop,
  onClose,
}: ScheduledStopModalProps) {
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

  const hasReliableTimings = hasReliableSlideTimings(hymn);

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
                Programar parada en diapositiva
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
          Elige la diapositiva al finalizar la cual se detendrá automáticamente
          la reproducción del himno.
        </p>

        {!hasReliableTimings && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300">
            Este himno no tiene marcas de tiempo completas por diapositiva.
            Las diapositivas sin tiempo de fin no se pueden programar.
          </div>
        )}

        <div className="mt-4 space-y-2">
          <button
            type="button"
            onClick={() => onSelectStop(null)}
            className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
              currentStopAtSlideIndex === null
                ? "border-primary-500 bg-primary-50 text-primary-700 ring-2 ring-primary-500/20 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-300"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <div>
              <p className="text-xs font-semibold">
                Sin parada programada (himno completo)
              </p>
              <p className="text-[11px] opacity-75">
                Reproduce todas las estrofas hasta el final de la pista
              </p>
            </div>
            {currentStopAtSlideIndex === null && (
              <Check className="h-4 w-4 shrink-0" />
            )}
          </button>

          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
            {hymn.slides.map((slide, idx) => {
              const nextSlide = hymn.slides[idx + 1] ?? null;
              const isLastSlide = idx === hymn.slides.length - 1;
              const resolvedEndMs = slide.endMs ?? nextSlide?.startMs ?? null;
              const isDisabled = !isLastSlide && resolvedEndMs === null;
              const isSelected = currentStopAtSlideIndex === slide.index;
              const previewText = getSlidePreviewText(slide);

              return (
                <button
                  key={slide.index}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => onSelectStop(slide.index)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                    isSelected
                      ? "border-primary-500 bg-primary-50 text-primary-800 ring-2 ring-primary-500/20 dark:border-primary-400 dark:bg-primary-950/60 dark:text-primary-200"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-200 dark:hover:bg-slate-800/80"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                          isSelected
                            ? "bg-primary-600 text-white dark:bg-primary-500"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {slide.label}
                      </span>
                      <span className="text-[11px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                        Diap. {slide.index}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-600 dark:text-slate-300">
                      {previewText || "Sin letra extraída"}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                      {isDisabled
                        ? "Sin tiempo"
                        : `Fin ${formatTimeMs(slide.endMs ?? resolvedEndMs)}`}
                    </span>
                    {isSelected && (
                      <Check className="h-4 w-4 text-primary-600 dark:text-primary-400" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
