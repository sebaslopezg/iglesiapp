import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  closeProjectorWindow,
  fetchProjectorState,
  ProjectorState,
} from "../services/projectorService";

const DEFAULT_STATE: ProjectorState = {
  verse: null,
  style: {
    background_color: "#000000",
    text_color: "#ffffff",
    font_family: "Inter, 'Segoe UI', system-ui, sans-serif",
  },
  is_blanked: false,
};

export function ProjectorView() {
  const [state, setState] = useState<ProjectorState>(DEFAULT_STATE);
  const [fittedFontSize, setFittedFontSize] = useState(64);
  const [resizeTick, setResizeTick] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    fetchProjectorState()
      .then((initial) => setState(initial))
      .catch(() => {});

    listen<ProjectorState>("projector:update", (event) => {
      setState(event.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeProjectorWindow().catch(() => {});
      }
    }
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      unlisten?.();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      setResizeTick((tick) => tick + 1);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl || !state.verse || state.is_blanked) return;

    const maxHeight = container.clientHeight;
    const maxWidth = container.clientWidth;
    if (maxHeight <= 0 || maxWidth <= 0) return;

    let low = 20;
    let high = 180;
    let best = low;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      textEl.style.fontSize = `${mid}px`;

      const fitsHeight = textEl.scrollHeight <= maxHeight;
      const fitsWidth = textEl.scrollWidth <= maxWidth;

      if (fitsHeight && fitsWidth) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    textEl.style.fontSize = `${best}px`;
    setFittedFontSize(best);
  }, [state.verse, state.style.font_family, state.is_blanked, resizeTick]);

  const showVerse = Boolean(state.verse && !state.is_blanked);

  return (
    <div
      style={{
        backgroundColor: state.style.background_color,
        color: state.style.text_color,
        fontFamily: state.style.font_family,
      }}
      className="flex h-screen w-screen select-none flex-col overflow-hidden px-[6vw] py-[6vh] transition-colors duration-200"
    >
      <div
        ref={containerRef}
        className="flex min-h-0 flex-1 items-center justify-center overflow-hidden"
      >
        {showVerse && state.verse && (
          <div
            ref={textRef}
            style={{
              fontSize: `${fittedFontSize}px`,
              lineHeight: 1.28,
            }}
            className="w-full break-words text-center font-semibold tracking-tight"
          >
            {state.verse.text}
          </div>
        )}
      </div>

      {showVerse && state.verse && (
        <footer className="mt-6 shrink-0 text-center">
          <p
            style={{ fontSize: "clamp(20px, 2.4vw, 42px)" }}
            className="font-bold tracking-wide opacity-80"
          >
            {state.verse.reference}
            {state.verse.version_id ? ` · ${state.verse.version_id}` : ""}
          </p>
        </footer>
      )}
    </div>
  );
}
