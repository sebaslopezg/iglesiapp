import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import { BookOpen, Eye, EyeOff, MonitorUp, Music, Settings } from "lucide-react";
import { BibleViewer, VerseSelectionSource } from "./components/BibleViewer";
import { HymnalView } from "./components/HymnalView";
import {
  ProjectorConfig,
  SettingsModal,
} from "./components/SettingsModal";
import { UpdateModal } from "./components/UpdateModal";
import { VersionManagerModal } from "./components/VersionManagerModal";
import { PROJECTOR_FONT_OPTIONS } from "./constants/projector";
import { PrimaryColorId } from "./constants/themes";
import {
  clearProjectorBackgroundImage,
  closeProjectorWindow,
  loadProjectorBackgroundImage,
  openProjectorWindow,
  ProjectedVerse,
  ProjectorStyle,
  saveProjectorBackgroundImage,
  setProjectorVisibility,
  updateProjectorState,
} from "./services/projectorService";
import {
  DEFAULT_SHORTCUTS_CONFIG,
  matchesShortcut,
  ShortcutsConfig,
} from "./utils/shortcuts";

type ActiveTab = "bible" | "hymnal";

const PROJECTOR_CONFIG_KEY = "projector_config";
const SHORTCUTS_CONFIG_KEY = "shortcuts_config";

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
  const [activeTab, setActiveTab] = useState<ActiveTab>("bible");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem("theme") === "dark";
  });
  const [primaryColor, setPrimaryColor] = useState<PrimaryColorId>(() => {
    return (localStorage.getItem("primaryColor") as PrimaryColorId) || "indigo";
  });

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

  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [versionsRefreshKey, setVersionsRefreshKey] = useState(0);

  const anyModalOpen =
    isSettingsModalOpen || isVersionModalOpen || isUpdateModalOpen;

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
    if (anyModalOpen || !projectorConfig.enabled) return;

    function handleShowShortcut(event: KeyboardEvent) {
      if (matchesShortcut(event, shortcutsConfig.showVerseShortcut)) {
        event.preventDefault();
        handleShowSelectedVerse();
      }
    }

    window.addEventListener("keydown", handleShowShortcut);
    return () => window.removeEventListener("keydown", handleShowShortcut);
  }, [
    anyModalOpen,
    projectorConfig.enabled,
    shortcutsConfig.showVerseShortcut,
    handleShowSelectedVerse,
  ]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={() => setActiveTab("bible")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === "bible"
                ? "bg-primary-600 text-white shadow-xs dark:bg-primary-500"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Biblia
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("hymnal")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === "hymnal"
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
            onClick={() => setIsSettingsModalOpen(true)}
            aria-label="Configuración"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden">
        {activeTab === "bible" ? (
          <BibleViewer
            versionsRefreshKey={versionsRefreshKey}
            onOpenVersionManager={() => setIsVersionModalOpen(true)}
            onSelectVerse={handleSelectVerse}
            shortcutsConfig={shortcutsConfig}
            shortcutsDisabled={anyModalOpen}
          />
        ) : (
          <HymnalView />
        )}
      </div>

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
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
        onOpenVersions={() => setIsVersionModalOpen(true)}
        onOpenUpdates={() => setIsUpdateModalOpen(true)}
      />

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
