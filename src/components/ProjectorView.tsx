import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import {
  closeProjectorWindow,
  fetchProjectorState,
  ProjectorState,
  setProjectorVisibility,
} from "../services/projectorService";

const DEFAULT_STATE: ProjectorState = {
  verse: null,
  hymn_slide: null,
  style: {
    background_color: "#000000",
    text_color: "#ffffff",
    font_family: "Inter, 'Segoe UI', system-ui, sans-serif",
    background_image: null,
    bg_blur: 0,
    bg_brightness: 100,
    bg_contrast: 100,
    bg_saturate: 100,
    bg_overlay_opacity: 35,
  },
  is_blanked: false,
};

export function ProjectorView() {
  const [state, setState] = useState<ProjectorState>(DEFAULT_STATE);
  const [fittedFontSize, setFittedFontSize] = useState(64);
  const [resizeTick, setResizeTick] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const isHymnActiveRef = useRef(false);

  useEffect(() => {
    isHymnActiveRef.current = Boolean(state.hymn_slide);
  }, [state.hymn_slide]);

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
        if (isHymnActiveRef.current) {
          emit("hymnal:escape-stop").catch(() => {});
          closeProjectorWindow().catch(() => {});
        } else {
          setProjectorVisibility(false).catch(() => {});
        }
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
    if (
      !container ||
      !textEl ||
      state.is_blanked ||
      (!state.verse && !state.hymn_slide)
    ) {
      return;
    }

    const maxHeight = container.clientHeight;
    const maxWidth = container.clientWidth;
    if (maxHeight <= 0 || maxWidth <= 0) return;

    let low = 20;
    let high = state.hymn_slide
      ? state.hymn_slide.kind === "cover"
        ? 140
        : 120
      : 180;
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
  }, [
    state.verse,
    state.hymn_slide,
    state.style.font_family,
    state.is_blanked,
    resizeTick,
  ]);

  const hymnSlide = state.hymn_slide ?? null;
  const showHymn = Boolean(hymnSlide && !state.is_blanked);
  const showVerse = Boolean(!hymnSlide && state.verse && !state.is_blanked);
  const hasBgImage = Boolean(state.style.background_image);
  const imageFilter = `blur(${state.style.bg_blur}px) brightness(${state.style.bg_brightness}%) contrast(${state.style.bg_contrast}%) saturate(${state.style.bg_saturate}%)`;
  const textShadow = hasBgImage ? "0 3px 18px rgba(0, 0, 0, 0.55)" : "none";

  const hymnLyricLines = hymnSlide
    ? hymnSlide.lines.length > 0
      ? hymnSlide.lines
      : hymnSlide.text.trim().length > 0
        ? hymnSlide.text.split("\n")
        : []
    : [];

  return (
    <div
      style={{
        backgroundColor: state.style.background_color,
        color: state.style.text_color,
        fontFamily: state.style.font_family,
      }}
      className="relative flex h-screen w-screen select-none flex-col overflow-hidden px-[6vw] py-[6vh] transition-colors duration-200"
    >
      {hasBgImage && state.style.background_image && (
        <>
          <img
            src={state.style.background_image}
            alt=""
            style={{ filter: imageFilter }}
            className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover"
          />
          <div
            style={{
              backgroundColor: `rgba(0, 0, 0, ${state.style.bg_overlay_opacity / 100})`,
            }}
            className="pointer-events-none absolute inset-0"
          />
        </>
      )}

      <div
        ref={containerRef}
        className="relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-hidden"
      >
        {showHymn && hymnSlide && hymnSlide.kind === "cover" && (
          <div
            ref={textRef}
            style={{
              fontSize: `${fittedFontSize}px`,
              lineHeight: 1.2,
              textShadow,
            }}
            className="flex w-full flex-col items-center justify-center gap-[0.35em] break-words text-center"
          >
            <span
              style={{
                fontSize: "0.34em",
                backgroundColor:
                  "color-mix(in srgb, currentColor 12%, transparent)",
                borderColor:
                  "color-mix(in srgb, currentColor 28%, transparent)",
              }}
              className="inline-flex items-center rounded-full border px-[0.75em] py-[0.2em] font-bold tracking-wider tabular-nums"
            >
              #{hymnSlide.padded_number}
            </span>

            <h1 className="font-bold tracking-tight">{hymnSlide.title}</h1>

            {hymnSlide.bible_reference && (
              <p
                style={{ fontSize: "0.38em" }}
                className="mt-[0.15em] font-semibold tracking-wide opacity-80"
              >
                {hymnSlide.bible_reference}
              </p>
            )}
          </div>
        )}

        {showHymn && hymnSlide && hymnSlide.kind !== "cover" && (
          <div
            ref={textRef}
            style={{
              fontSize: `${fittedFontSize}px`,
              lineHeight: 1.32,
              textShadow,
            }}
            className="w-full break-words text-center font-semibold tracking-tight"
          >
            {hymnLyricLines.length > 0 ? (
              <div className="space-y-[0.22em]">
                {hymnLyricLines.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </div>
            ) : (
              <div className="space-y-[0.3em]">
                <p className="font-bold">{hymnSlide.title}</p>
                <p style={{ fontSize: "0.55em" }} className="opacity-75">
                  {hymnSlide.label}
                </p>
              </div>
            )}
          </div>
        )}

        {showVerse && state.verse && (
          <div
            ref={textRef}
            style={{
              fontSize: `${fittedFontSize}px`,
              lineHeight: 1.28,
              textShadow,
            }}
            className="w-full break-words text-center font-semibold tracking-tight"
          >
            {state.verse.text}
          </div>
        )}
      </div>

      {showHymn && hymnSlide && hymnSlide.kind !== "cover" && (
        <footer className="relative z-10 mt-6 shrink-0 text-center">
          <p
            style={{
              fontSize: "clamp(18px, 2.2vw, 38px)",
              textShadow: hasBgImage
                ? "0 2px 12px rgba(0, 0, 0, 0.55)"
                : "none",
            }}
            className="font-bold tracking-wide opacity-85"
          >
            #{hymnSlide.padded_number} · {hymnSlide.title} · {hymnSlide.label}
          </p>
        </footer>
      )}

      {showVerse && state.verse && (
        <footer className="relative z-10 mt-6 shrink-0 text-center">
          <p
            style={{
              fontSize: "clamp(20px, 2.4vw, 42px)",
              textShadow: hasBgImage
                ? "0 2px 12px rgba(0, 0, 0, 0.55)"
                : "none",
            }}
            className="font-bold tracking-wide opacity-85"
          >
            {state.verse.reference}
            {state.verse.version_id ? ` · ${state.verse.version_id}` : ""}
          </p>
        </footer>
      )}
    </div>
  );
}
