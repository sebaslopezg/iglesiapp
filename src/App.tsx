import { useEffect, useState } from "react";
import { BookOpen, Moon, Music, Sun } from "lucide-react";
import { BibleViewer } from "./components/BibleViewer";
import { HymnalView } from "./components/HymnalView";

type ActiveTab = "bible" | "hymnal";

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("bible");
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem("theme") === "dark";
  });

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

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside className="flex w-56 flex-col border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-8 px-2">
          <span className="text-lg font-bold tracking-tight text-indigo-600 dark:text-indigo-400">
            IglesiApp
          </span>
        </div>

        <nav className="flex flex-1 flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("bible")}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              activeTab === "bible"
                ? "bg-indigo-600 text-white shadow-sm dark:bg-indigo-500"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            Biblia
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("hymnal")}
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              activeTab === "hymnal"
                ? "bg-indigo-600 text-white shadow-sm dark:bg-indigo-500"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Music className="h-4 w-4" />
            Himnario
          </button>
        </nav>

        <button
          type="button"
          onClick={() => setIsDarkMode((prev) => !prev)}
          className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {isDarkMode ? (
            <>
              <Sun className="h-4 w-4" />
              Modo claro
            </>
          ) : (
            <>
              <Moon className="h-4 w-4" />
              Modo oscuro
            </>
          )}
        </button>
      </aside>

      <div className="flex-1 overflow-hidden">
        {activeTab === "bible" ? <BibleViewer /> : <HymnalView />}
      </div>
    </div>
  );
}

export default App;
