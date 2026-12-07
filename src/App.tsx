import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { open, save } from "@tauri-apps/plugin-dialog";
import { BookOpen, Eye, EyeOff, MonitorUp, Music, Settings } from "lucide-react";
import { BibleViewer, VerseSelectionSource } from "./components/BibleViewer";
import { HymnalView } from "./components/HymnalView";
import {
  ProjectorConfig,
  SettingsPage,
} from "./components/SettingsPage";
import { UpdateModal } from "./components/UpdateModal";
import { VersionManagerModal } from "./components/VersionManagerModal";
import { PROJECTOR_FONT_OPTIONS } from "./constants/projector";
import {
  DEFAULT_PRIMARY_COLOR,
  isValidPrimaryColor,
  PrimaryColorId,
} from "./constants/themes";
import {
  clearProjectorBackgroundImage,
  closeProjectorWindow,
  loadProjectorBackgroundImage,
  openProjectorWindow,
  ProjectedVerse,
  ProjectorStyle,
  readTextFile,
  saveProjectorBackgroundDataUrl,
  saveProjectorBackgroundImage,
  setProjectorVisibility,
  updateProjectorState,
  writeTextFile,
} from "./services/projectorService";
import {
  DEFAULT_SHORTCUTS_CONFIG,
  matchesShortcut,
  ShortcutsConfig,
} from "./utils/shortcuts";

type MainTab = "bible" | "hymnal";
type ActiveView = MainTab | "settings";

interface ExportedConfigPayload {
  schemaVersion: number;
  isDarkMode: boolean;
  primaryColor: PrimaryColorId;
  defaultBibleVersionId?: string;
  projectorConfig: Omit<ProjectorConfig, "enabled">;
  shortcutsConfig: ShortcutsConfig;
  projectorBackgroundImage: string | null;
}

const PROJECTOR_CONFIG_KEY = "projector_config";
const SHORTCUTS_CONFIG_KEY = "shortcuts_config";
const DEFAULT_BIBLE_VERSION_KEY = "default_bible_version";

const DEFAULT_PROJECTOR_CONFIG: ProjectorConfig = {
  enabled: false,
  monitorIndex: 1,
  backgroundColor: "#000000",
  textColor: "#ffffff",
  fontFamily: PROJECTOR_FONT_OPTIONS[0].cssFamily,
  projectionMode: "click",
  autoProjectOnNavigate: true,
  bgBlur: 0,
  bgBrightness: 100,
  bgContrast: 100,
  bgSaturate: 100,
  bgOverlayOpacity: 35,
};

export function App() {
  const [activeView, setActiveView] = useState<ActiveView>("bible");
  const [lastMainTab, setLastMainTab] = useState<MainTab>("bible");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem("theme") === "dark";
  });
  const [primaryColor, setPrimaryColor] = useState<PrimaryColorId>(() => {
    const saved = localStorage.getItem("primaryColor");
    return isValidPrimaryColor(saved) ? saved : DEFAULT_PRIMARY_COLOR;
  });
  const [defaultBibleVersionId, setDefaultBibleVersionId] = useState<string>(
    () => localStorage.getItem(DEFAULT_BIBLE_VERSION_KEY) || ""
  );

  const [projectorConfig, setProjectorConfig] = useState<ProjectorConfig>(
    () => {
      try {
        const saved = localStorage.getItem(PROJECTOR_CONFIG_KEY);
        if (saved) {
          return {
            ...DEFAULT_PROJECTOR_CONFIG,
            ...JSON.parse(saved),
            enabled: false,
          };
        }
      } catch {
        // Fallback to defaults
      }
      return DEFAULT_PROJECTOR_CONFIG;
    }
  );
  const [projectorBackgroundImage, setProjectorBackgroundImage] = useState<
    string | null
  >(null);

  const [shortcutsConfig, setShortcutsConfig] = useState<ShortcutsConfig>(
    () => {
      try {
        const saved = localStorage.getItem(SHORTCUTS_CONFIG_KEY);
        if (saved) {
          return { ...DEFAULT_SHORTCUTS_CONFIG, ...JSON.parse(saved) };
        }
      } catch {
        // Fallback to defaults
      }
      return DEFAULT_SHORTCUTS_CONFIG;
    }
  );

  const [selectedVerse, setSelectedVerse] = useState<ProjectedVerse | null>(
    null
  );
  const [projectedVerse, setProjectedVerse] = useState<ProjectedVerse | null>(
    null
  );
  const [isProjectorHidden, setIsProjectorHidden] = useState(false);

  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [versionsRefreshKey, setVersionsRefreshKey] = useState(0);

  const anyModalOpen = isVersionModalOpen || isUpdateModalOpen;
  const shortcutsDisabled = anyModalOpen || activeView === "settings";

  const buildProjectorStyle = useCallback((): ProjectorStyle => {
    return {
      background_color: projectorConfig.backgroundColor,
      text_color: projectorConfig.textColor,
      font_family: projectorConfig.fontFamily,
      background_image: projectorBackgroundImage,
      bg_blur: projectorConfig.bgBlur,
      bg_brightness: projectorConfig.bgBrightness,
      bg_contrast: projectorConfig.bgContrast,
      bg_saturate: projectorConfig.bgSaturate,
      bg_overlay_opacity: projectorConfig.bgOverlayOpacity,
    };
  }, [projectorConfig, projectorBackgroundImage]);

  useEffect(() => {
    loadProjectorBackgroundImage()
      .then((img) => setProjectorBackgroundImage(img))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<boolean>("projector:visibility-changed", (event) => {
      setIsProjectorHidden(!event.payload);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      root.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDarkMode]);

  useEffect(() => {
    document.documentElement.setAttribute("data-primary", primaryColor);
    localStorage.setItem("primaryColor", primaryColor);
  }, [primaryColor]);

  useEffect(() => {
    localStorage.setItem(DEFAULT_BIBLE_VERSION_KEY, defaultBibleVersionId);
  }, [defaultBibleVersionId]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PROJECTOR_CONFIG_KEY,
        JSON.stringify(projectorConfig)
      );
    } catch {
      // Ignore storage errors
    }
  }, [projectorConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SHORTCUTS_CONFIG_KEY,
        JSON.stringify(shortcutsConfig)
      );
    } catch {
      // Ignore storage errors
    }
  }, [shortcutsConfig]);

  useEffect(() => {
    const payload = {
      verse: projectedVerse,
      style: buildProjectorStyle(),
      is_blanked: false,
    };

    if (projectorConfig.enabled) {
      setIsProjectorHidden(false);
      updateProjectorState(payload)
        .then(() => openProjectorWindow(projectorConfig.monitorIndex))
        .catch(() => {});
    } else {
      setIsProjectorHidden(false);
      closeProjectorWindow().catch(() => {});
    }
  }, [projectorConfig.enabled, projectorConfig.monitorIndex]);

  useEffect(() => {
    updateProjectorState({
      verse: projectedVerse,
      style: buildProjectorStyle(),
      is_blanked: false,
    }).catch(() => {});
  }, [projectedVerse, buildProjectorStyle, projectorConfig.enabled]);

  function handleSelectMainTab(tab: MainTab) {
    setLastMainTab(tab);
    setActiveView(tab);
  }

  function handleToggleSettingsPage() {
    if (activeView === "settings") {
      setActiveView(lastMainTab);
    } else {
      setActiveView("settings");
    }
  }

  async function handleToggleProjectorVisibility() {
    if (!projectorConfig.enabled) return;
    const nextVisible = isProjectorHidden;
    setIsProjectorHidden(!nextVisible);
    try {
      await setProjectorVisibility(nextVisible, projectorConfig.monitorIndex);
    } catch {
      // Ignore visibility toggle errors
    }
  }

  async function handlePickBackgroundImage() {
    const selected = await open({
      multiple: false,
      filters: [
        { name: "Imágenes", extensions: ["png", "jpg", "jpeg", "webp"] },
      ],
    });
    if (typeof selected === "string") {
      try {
        const dataUrl = await saveProjectorBackgroundImage(selected);
        setProjectorBackgroundImage(dataUrl);
      } catch {
        // Ignore read/save errors
      }
    }
  }

  async function handleClearBackgroundImage() {
    try {
      await clearProjectorBackgroundImage();
    } catch {
      // Ignore delete errors
    }
    setProjectorBackgroundImage(null);
  }

  async function handleExportConfig(): Promise<string | null> {
    const targetPath = await save({
      defaultPath: "iglesiapp-config.json",
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!targetPath) return null;

    const { enabled: _ignored, ...portableProjector } = projectorConfig;
    const payload: ExportedConfigPayload = {
      schemaVersion: 1,
      isDarkMode,
      primaryColor,
      defaultBibleVersionId,
      projectorConfig: portableProjector,
      shortcutsConfig,
      projectorBackgroundImage,
    };

    await writeTextFile(targetPath, JSON.stringify(payload, null, 2));
    return "Configuración exportada correctamente.";
  }

  async function handleImportConfig(): Promise<string | null> {
    const selected = await open({
      multiple: false,
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (typeof selected !== "string") return null;

    const raw = await readTextFile(selected);
    const parsed = JSON.parse(raw) as Partial<ExportedConfigPayload>;

    if (typeof parsed.isDarkMode === "boolean") {
      setIsDarkMode(parsed.isDarkMode);
    }
    if (
      typeof parsed.primaryColor === "string" &&
      isValidPrimaryColor(parsed.primaryColor)
    ) {
      setPrimaryColor(parsed.primaryColor);
    }
    if (typeof parsed.defaultBibleVersionId === "string") {
      setDefaultBibleVersionId(parsed.defaultBibleVersionId);
    }
    if (parsed.projectorConfig && typeof parsed.projectorConfig === "object") {
      setProjectorConfig((prev) => ({
        ...DEFAULT_PROJECTOR_CONFIG,
        ...parsed.projectorConfig,
        enabled: prev.enabled,
      }));
    }
    if (parsed.shortcutsConfig && typeof parsed.shortcutsConfig === "object") {
      setShortcutsConfig({
        ...DEFAULT_SHORTCUTS_CONFIG,
        ...parsed.shortcutsConfig,
      });
    }
    if (parsed.projectorBackgroundImage) {
      await saveProjectorBackgroundDataUrl(parsed.projectorBackgroundImage);
      setProjectorBackgroundImage(parsed.projectorBackgroundImage);
    } else if (parsed.projectorBackgroundImage === null) {
      await clearProjectorBackgroundImage();
      setProjectorBackgroundImage(null);
    }

    return "Configuración importada y aplicada correctamente.";
  }

  const handleShowSelectedVerse = useCallback(() => {
    if (!selectedVerse) return;
    setProjectedVerse(selectedVerse);
    if (isProjectorHidden && projectorConfig.enabled) {
      setIsProjectorHidden(false);
      setProjectorVisibility(true, projectorConfig.monitorIndex).catch(
        () => {}
      );
    }
  }, [
    selectedVerse,
    isProjectorHidden,
    projectorConfig.enabled,
    projectorConfig.monitorIndex,
  ]);

  const handleSelectVerse = useCallback(
    (verse: ProjectedVerse, source: VerseSelectionSource) => {
      setSelectedVerse(verse);
      const shouldAutoProject =
        projectorConfig.projectionMode === "click" ||
        (projectorConfig.projectionMode === "manual" &&
          projectorConfig.autoProjectOnNavigate &&
          source === "navigate");

      if (shouldAutoProject) {
        setProjectedVerse(verse);
        if (isProjectorHidden && projectorConfig.enabled) {
          setIsProjectorHidden(false);
          setProjectorVisibility(true, projectorConfig.monitorIndex).catch(
            () => {}
          );
        }
      }
    },
    [
      projectorConfig.projectionMode,
      projectorConfig.autoProjectOnNavigate,
      projectorConfig.enabled,
      projectorConfig.monitorIndex,
      isProjectorHidden,
    ]
  );

  useEffect(() => {
    if (!projectorConfig.enabled) return;

    function handleMainWindowKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !anyModalOpen && !isProjectorHidden) {
        event.preventDefault();
        setIsProjectorHidden(true);
        setProjectorVisibility(false, projectorConfig.monitorIndex).catch(
          () => {}
        );
        return;
      }

      if (
        !shortcutsDisabled &&
        matchesShortcut(event, shortcutsConfig.showVerseShortcut)
      ) {
        event.preventDefault();
        handleShowSelectedVerse();
      }
    }

    window.addEventListener("keydown", handleMainWindowKeyDown);
    return () => window.removeEventListener("keydown", handleMainWindowKeyDown);
  }, [
    anyModalOpen,
    shortcutsDisabled,
    projectorConfig.enabled,
    projectorConfig.monitorIndex,
    isProjectorHidden,
    shortcutsConfig.showVerseShortcut,
    handleShowSelectedVerse,
  ]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => handleSelectMainTab("bible")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeView === "bible"
                ? "bg-primary-600 text-white shadow-xs dark:bg-primary-500"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Biblia
          </button>
          <button
            type="button"
            onClick={() => handleSelectMainTab("hymnal")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeView === "hymnal"
                ? "bg-primary-600 text-white shadow-xs dark:bg-primary-500"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            Himnario
          </button>
        </div>

        <div className="flex items-center gap-2">
          {projectorConfig.enabled &&
            projectorConfig.projectionMode === "manual" && (
              <button
                type="button"
                disabled={!selectedVerse}
                onClick={handleShowSelectedVerse}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary-700 disabled:opacity-40 dark:bg-primary-500 dark:hover:bg-primary-400"
              >
                <MonitorUp className="h-3.5 w-3.5" />
                Mostrar
              </button>
            )}

          {projectorConfig.enabled && (
            <button
              type="button"
              onClick={handleToggleProjectorVisibility}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isProjectorHidden
                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  : "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              }`}
            >
              {isProjectorHidden ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Pantalla oculta
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  Proyectando
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleSettingsPage}
            aria-label="Configuración"
            className={`inline-flex items-center justify-center rounded-xl border p-2 transition-colors ${
              activeView === "settings"
                ? "border-primary-600 bg-primary-600 text-white dark:border-primary-500 dark:bg-primary-500"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden">
        {activeView === "bible" && (
          <BibleViewer
            versionsRefreshKey={versionsRefreshKey}
            defaultBibleVersionId={defaultBibleVersionId}
            onOpenVersionManager={() => setIsVersionModalOpen(true)}
            onSelectVerse={handleSelectVerse}
            shortcutsConfig={shortcutsConfig}
            shortcutsDisabled={shortcutsDisabled}
          />
        )}
        {activeView === "hymnal" && <HymnalView />}
        {activeView === "settings" && (
          <SettingsPage
            onBack={() => setActiveView(lastMainTab)}
            isDarkMode={isDarkMode}
            onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
            primaryColor={primaryColor}
            onChangePrimaryColor={setPrimaryColor}
            projectorConfig={projectorConfig}
            onChangeProjectorConfig={setProjectorConfig}
            projectorBackgroundImage={projectorBackgroundImage}
            onPickBackgroundImage={handlePickBackgroundImage}
            onClearBackgroundImage={handleClearBackgroundImage}
            shortcutsConfig={shortcutsConfig}
            onChangeShortcutsConfig={setShortcutsConfig}
            defaultBibleVersionId={defaultBibleVersionId}
            onChangeDefaultBibleVersionId={setDefaultBibleVersionId}
            versionsRefreshKey={versionsRefreshKey}
            onOpenVersions={() => setIsVersionModalOpen(true)}
            onOpenUpdates={() => setIsUpdateModalOpen(true)}
            onExportConfig={handleExportConfig}
            onImportConfig={handleImportConfig}
          />
        )}
      </div>

      <VersionManagerModal
        isOpen={isVersionModalOpen}
        onClose={() => setIsVersionModalOpen(false)}
        onVersionsChanged={() => setVersionsRefreshKey((key) => key + 1)}
      />

      <UpdateModal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
      />
    </div>
  );
}

export default App;
