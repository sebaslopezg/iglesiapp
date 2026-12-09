import { useEffect, useState } from "react";
import { ListPlus, Plus, Star, Trash2, X } from "lucide-react";
import {
  AudioTrackMode,
  FavoriteHymnItem,
  HymnEntry,
  HymnPlaylist,
} from "../services/hymnalService";

interface FavoriteModalProps {
  hymn: HymnEntry;
  existingFavorite: FavoriteHymnItem | null;
  defaultTrackMode: AudioTrackMode;
  defaultVariantIndex: number;
  onSave: (trackMode: AudioTrackMode, variantIndex: number) => void;
  onRemove?: () => void;
  onClose: () => void;
}

export function FavoriteModal({
  hymn,
  existingFavorite,
  defaultTrackMode,
  defaultVariantIndex,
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

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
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
              <select
                id="favorite-variant-select"
                value={selectedVariant}
                onChange={(e) => setSelectedVariant(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
              >
                <option value={-1}>Amenes (Principal)</option>
                {variants.map((variant, idx) => (
                  <option key={variant.label} value={idx}>
                    {variant.label}
                  </option>
                ))}
              </select>
            </div>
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
              onClick={() => onSave(selectedMode, selectedVariant)}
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
  onAdd: (
    playlistId: string,
    trackMode: AudioTrackMode,
    variantIndex: number
  ) => void;
  onCreatePlaylistAndAdd: (
    playlistName: string,
    trackMode: AudioTrackMode,
    variantIndex: number
  ) => void;
  onClose: () => void;
}

export function AddToPlaylistModal({
  hymn,
  playlists,
  defaultPlaylistId,
  defaultTrackMode,
  defaultVariantIndex,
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

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  const variants = hymn.audio.variants ?? [];
  const hasSung = Boolean(hymn.audio.sung);
  const hasInstrumental = Boolean(hymn.audio.instrumental);

  function handleConfirm() {
    if (creatingNew) {
      const trimmed = newPlaylistName.trim();
      if (!trimmed) return;
      onCreatePlaylistAndAdd(trimmed, selectedMode, selectedVariant);
      return;
    }
    if (!selectedPlaylistId) return;
    onAdd(selectedPlaylistId, selectedMode, selectedVariant);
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
              <select
                id="playlist-select"
                value={selectedPlaylistId}
                onChange={(e) => setSelectedPlaylistId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
              >
                {playlists.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name} ({pl.items.length})
                  </option>
                ))}
              </select>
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
              <select
                id="playlist-variant-select"
                value={selectedVariant}
                onChange={(e) => setSelectedVariant(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
              >
                <option value={-1}>Amenes (Principal)</option>
                {variants.map((variant, idx) => (
                  <option key={variant.label} value={idx}>
                    {variant.label}
                  </option>
                ))}
              </select>
            </div>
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
