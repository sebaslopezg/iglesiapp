import { FormEvent, useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  CheckCircle2,
  Download,
  FolderUp,
  Loader2,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  CatalogEntry,
  deleteBibleVersion,
  downloadBibleVersion,
  fetchBibleCatalog,
  importBibleJson,
} from "../services/bibleService";

interface VersionManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVersionsChanged: () => void;
}

export function VersionManagerModal({
  isOpen,
  onClose,
  onVersionsChanged,
}: VersionManagerModalProps) {
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [selectedLanguage, setSelectedLanguage] = useState("ALL");
  const [filterText, setFilterText] = useState("");

  const [showImportForm, setShowImportForm] = useState(false);
  const [importFilePath, setImportFilePath] = useState("");
  const [importId, setImportId] = useState("");
  const [importName, setImportName] = useState("");
  const [importLanguage, setImportLanguage] = useState("Español");
  const [isImporting, setIsImporting] = useState(false);

  async function loadCatalog() {
    setLoadingCatalog(true);
    setErrorMessage(null);
    try {
      const items = await fetchBibleCatalog();
      setCatalog(items);
    } catch (err) {
      setErrorMessage(String(err));
    } finally {
      setLoadingCatalog(false);
    }
  }

  useEffect(() => {
    if (isOpen) {
      loadCatalog();
      setStatusMessage(null);
      setErrorMessage(null);
    }
  }, [isOpen]);

  const availableLanguages = useMemo(() => {
    const unique = new Set<string>();
    for (const item of catalog) {
      unique.add(item.language);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const query = filterText.trim().toLowerCase();
    return catalog.filter((item) => {
      if (selectedLanguage !== "ALL" && item.language !== selectedLanguage) {
        return false;
      }
      if (!query) return true;
      return (
        item.id.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query) ||
        item.language.toLowerCase().includes(query)
      );
    });
  }, [catalog, selectedLanguage, filterText]);

  if (!isOpen) return null;

  async function handleDownload(item: CatalogEntry) {
    setActiveVersionId(item.id);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const info = await downloadBibleVersion(
        item.id,
        item.name,
        item.language
      );
      setStatusMessage(
        `${info.name} descargada y guardada localmente (${info.verse_count.toLocaleString()} versículos).`
      );
      await loadCatalog();
      onVersionsChanged();
    } catch (err) {
      setErrorMessage(String(err));
    } finally {
      setActiveVersionId(null);
    }
  }

  async function handleDelete(versionId: string) {
    setActiveVersionId(versionId);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteBibleVersion(versionId);
      setStatusMessage(`Versión ${versionId} eliminada del almacenamiento local.`);
      await loadCatalog();
      onVersionsChanged();
    } catch (err) {
      setErrorMessage(String(err));
    } finally {
      setActiveVersionId(null);
    }
  }

  async function handlePickJsonFile() {
    const selected = await open({
      multiple: false,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (typeof selected === "string") {
      setImportFilePath(selected);
    }
  }

  async function handleImportSubmit(event: FormEvent) {
    event.preventDefault();
    if (!importFilePath || !importId.trim() || !importName.trim()) {
      setErrorMessage("Selecciona un archivo JSON y completa código y nombre.");
      return;
    }

    setIsImporting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const info = await importBibleJson(
        importFilePath,
        importId,
        importName,
        importLanguage
      );
      setStatusMessage(
        `${info.name} importada correctamente (${info.verse_count.toLocaleString()} versículos).`
      );
      setImportFilePath("");
      setImportId("");
      setImportName("");
      setShowImportForm(false);
      await loadCatalog();
      onVersionsChanged();
    } catch (err) {
      setErrorMessage(String(err));
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Versiones de la Biblia
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Descarga versiones en cualquier idioma para usarlas sin internet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {statusMessage && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
              {statusMessage}
            </div>
          )}

          {errorMessage && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
              {errorMessage}
            </div>
          )}

          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label
                htmlFor="catalog-search-input"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Filtrar versión
              </label>
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  id="catalog-search-input"
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder=""
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
                />
              </div>
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="catalog-language-select"
                className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Idioma
              </label>
              <select
                id="catalog-language-select"
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-primary-400 dark:focus:bg-slate-900"
              >
                <option value="ALL">
                  Todos ({availableLanguages.length})
                </option>
                {availableLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end sm:col-span-3">
              <button
                type="button"
                onClick={() => setShowImportForm((prev) => !prev)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <FolderUp className="h-3.5 w-3.5" />
                Importar JSON
              </button>
            </div>
          </div>

          {showImportForm && (
            <form
              onSubmit={handleImportSubmit}
              autoComplete="off"
              className="mb-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="import-version-id"
                    className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Código
                  </label>
                  <input
                    id="import-version-id"
                    type="text"
                    value={importId}
                    onChange={(e) => setImportId(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder=""
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-primary-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="import-version-name"
                    className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Nombre
                  </label>
                  <input
                    id="import-version-name"
                    type="text"
                    value={importName}
                    onChange={(e) => setImportName(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder=""
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-primary-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="import-version-lang"
                    className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Idioma
                  </label>
                  <input
                    id="import-version-lang"
                    type="text"
                    value={importLanguage}
                    onChange={(e) => setImportLanguage(e.target.value)}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder=""
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-primary-400"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handlePickJsonFile}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {importFilePath ? "Cambiar archivo JSON" : "Elegir archivo JSON"}
                </button>
                {importFilePath && (
                  <span className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                    {importFilePath}
                  </span>
                )}
                <button
                  type="submit"
                  disabled={isImporting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50 dark:bg-primary-500 dark:hover:bg-primary-400"
                >
                  {isImporting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Importar
                </button>
              </div>
            </form>
          )}

          {loadingCatalog ? (
            <div className="flex items-center justify-center py-10 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Cargando catálogo de versiones...
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Mostrando {filteredCatalog.length} de {catalog.length} versiones
              </p>
              {filteredCatalog.map((item) => {
                const isBusy = activeVersionId === item.id;
                return (
                  <div
                    key={`${item.language}-${item.id}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/70"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="flex items-center gap-2">
                        <span className="shrink-0 rounded-md bg-primary-100 px-2 py-0.5 text-xs font-bold text-primary-700 dark:bg-primary-950 dark:text-primary-300">
                          {item.id}
                        </span>
                        <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {item.language}
                        {item.installed &&
                          ` · ${item.verse_count.toLocaleString()} versículos guardados`}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {item.installed ? (
                        <>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-4 w-4" />
                            Instalada
                          </span>
                          <button
                            type="button"
                            disabled={isBusy || activeVersionId !== null}
                            onClick={() => handleDelete(item.id)}
                            aria-label={`Eliminar ${item.name}`}
                            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:border-rose-800 dark:hover:bg-rose-950 dark:hover:text-rose-400"
                          >
                            {isBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy || activeVersionId !== null}
                          onClick={() => handleDownload(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-700 disabled:opacity-50 dark:bg-primary-500 dark:hover:bg-primary-400"
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Descargando...
                            </>
                          ) : (
                            <>
                              <Download className="h-3.5 w-3.5" />
                              Descargar
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
