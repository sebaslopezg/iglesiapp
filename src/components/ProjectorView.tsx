import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import {
  fetchProjectorState,
  ProjectedHymnSlide,
  ProjectorState,
} from "../services/projectorService";
import { ForwardedKeyEvent, MODIFIER_KEYS } from "../utils/shortcuts";

function buildHymnFooterText(
  slide: ProjectedHymnSlide,
  showFooterTitle: boolean,
  showHymnNumber: boolean,
  showCurrentStanza: boolean
): string | null {
  const text = [
    showHymnNumber ? `#${slide.padded_number}` : null,
    showFooterTitle ? slide.title : null,
    showCurrentStanza ? slide.label : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return text || null;
}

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

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;

    listen<ProjectorState>("projector:update", (event) => {
      setState(event.payload);
    })
      .then((fn) => {
        if (disposed) {
          fn();
          return null;
        }
        unlisten = fn;
        return fetchProjectorState();
      })
      .then((initial) => {
        if (!disposed && initial) {
          setState(initial);
        }
      })
      .catch(() => {});

    function handleKeyDown(event: KeyboardEvent) {
      if (MODIFIER_KEYS.has(event.key)) return;
      event.preventDefault();
      const payload: ForwardedKeyEvent = {
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        metaKey: event.metaKey,
      };
      emit("projector:keydown", payload).catch(() => {});
    }
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      disposed = true;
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

  const hymnSlide = state.hymn_slide ?? null;
  const effectiveStyle = hymnSlide?.style ?? state.style;
  const showFooterTitle = hymnSlide?.show_footer_title ?? true;
  const showHymnNumber = hymnSlide?.show_hymn_number ?? true;
  const showCurrentStanza = hymnSlide?.show_current_stanza ?? true;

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
    effectiveStyle.font_family,
    showFooterTitle,
    showHymnNumber,
    showCurrentStanza,
    state.is_blanked,
    resizeTick,
  ]);

  const showHymn = Boolean(hymnSlide && !state.is_blanked);
  const showVerse = Boolean(!hymnSlide && state.verse && !state.is_blanked);
  const hasBgImage = Boolean(effectiveStyle.background_image);
  const imageFilter = `blur(${effectiveStyle.bg_blur}px) brightness(${effectiveStyle.bg_brightness}%) contrast(${effectiveStyle.bg_contrast}%) saturate(${effectiveStyle.bg_saturate}%)`;
  const textShadow = hasBgImage ? "0 3px 18px rgba(0, 0, 0, 0.55)" : "none";

  const hymnLyricLines = hymnSlide
    ? hymnSlide.lines.length > 0
      ? hymnSlide.lines
      : hymnSlide.text.trim().length > 0
        ? hymnSlide.text.split("\n")
        : []
    : [];

  const hymnFooterText =
    hymnSlide && hymnSlide.kind !== "cover"
      ? buildHymnFooterText(
          hymnSlide,
          showFooterTitle,
          showHymnNumber,
          showCurrentStanza
        )
      : null;

  return (
    <div
      style={{
        backgroundColor: effectiveStyle.background_color,
        color: effectiveStyle.text_color,
        fontFamily: effectiveStyle.font_family,
      }}
      className="relative flex h-screen w-screen select-none flex-col overflow-hidden px-[6vw] py-[6vh] transition-colors duration-200"
    >
      {hasBgImage && effectiveStyle.background_image && (
        <>
          <img
            src={effectiveStyle.background_image}
            alt=""
            style={{ filter: imageFilter }}
            className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover"
          />
          <div
            style={{
              backgroundColor: `rgba(0, 0, 0, ${effectiveStyle.bg_overlay_opacity / 100})`,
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
            {showHymnNumber && (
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
            )}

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

      {showHymn && hymnFooterText && (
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
            {hymnFooterText}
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
