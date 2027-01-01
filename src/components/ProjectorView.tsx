import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { resolveHymnalSlideImageUrl } from "../services/hymnalService";
import {
  fetchProjectorState,
  ProjectedHymnSlide,
  ProjectorState,
  ProjectorStyle,
  resolveBackgroundVideoUrl,
} from "../services/projectorService";
import { ForwardedKeyEvent, MODIFIER_KEYS } from "../utils/shortcuts";
import { BackgroundVideoLayer } from "./BackgroundVideoLayer";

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

const SLIDE_FADE_MS = 350;
const STYLE_FADE_MS = 350;

function projectorStyleKey(style: ProjectorStyle): string {
  return JSON.stringify({
    background_color: style.background_color,
    text_color: style.text_color,
    font_family: style.font_family,
    background_image: style.background_image ?? null,
    background_video: style.background_video ?? null,
    bg_video_loop: style.bg_video_loop ?? true,
    bg_video_fade: style.bg_video_fade ?? true,
    bg_blur: style.bg_blur,
    bg_brightness: style.bg_brightness,
    bg_contrast: style.bg_contrast,
    bg_saturate: style.bg_saturate,
    bg_overlay_opacity: style.bg_overlay_opacity,
  });
}

const DEFAULT_STATE: ProjectorState = {
  verse: null,
  hymn_slide: null,
  style: {
    background_color: "#000000",
    text_color: "#ffffff",
    font_family: "Inter, 'Segoe UI', system-ui, sans-serif",
    background_image: null,
    background_video: null,
    bg_video_loop: true,
    bg_video_fade: true,
    bg_blur: 0,
    bg_brightness: 100,
    bg_contrast: 100,
    bg_saturate: 100,
    bg_overlay_opacity: 35,
    show_verse_reference: true,
    show_verse_version: true,
    verse_meta_position: "bottom",
    verse_meta_font_size: 100,
  },
  is_blanked: false,
};

export function ProjectorView() {
  const [state, setState] = useState<ProjectorState>(DEFAULT_STATE);
  const [fittedFontSize, setFittedFontSize] = useState(64);
  const [resizeTick, setResizeTick] = useState(0);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [failedVideoUrl, setFailedVideoUrl] = useState<string | null>(null);

  const [baseImageUrl, setBaseImageUrl] = useState<string | null>(null);
  const [incomingImageUrl, setIncomingImageUrl] = useState<string | null>(null);
  const [incomingVisible, setIncomingVisible] = useState(false);
  const [styleFadeFrom, setStyleFadeFrom] = useState<ProjectorStyle | null>(null);
  const [styleFadeOpacity, setStyleFadeOpacity] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLDivElement | null>(null);
  const imageFadeTimerRef = useRef<number | null>(null);
  const imageFadeRafRef = useRef<number | null>(null);
  const styleFadeTimerRef = useRef<number | null>(null);
  const styleFadeRafRef = useRef<number | null>(null);
  const lastStyleKeyRef = useRef<string | null>(null);
  const lastStyleRef = useRef<ProjectorStyle | null>(null);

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

  useEffect(() => {
    return () => {
      if (imageFadeTimerRef.current !== null) {
        window.clearTimeout(imageFadeTimerRef.current);
      }
      if (imageFadeRafRef.current !== null) {
        cancelAnimationFrame(imageFadeRafRef.current);
      }
      if (styleFadeTimerRef.current !== null) {
        window.clearTimeout(styleFadeTimerRef.current);
      }
      if (styleFadeRafRef.current !== null) {
        cancelAnimationFrame(styleFadeRafRef.current);
      }
    };
  }, []);

  const hymnSlide = state.hymn_slide ?? null;
  const effectiveStyle = hymnSlide?.style ?? state.style;
  const showFooterTitle = hymnSlide?.show_footer_title ?? true;
  const footerFontSize = hymnSlide?.footer_font_size ?? 100;
  const showHymnNumber = hymnSlide?.show_hymn_number ?? true;
  const showCurrentStanza = hymnSlide?.show_current_stanza ?? true;
  const slideFadeTransition = hymnSlide?.slide_fade_transition ?? false;
  const hymnTextAlign = effectiveStyle.text_align ?? "center";
  const effectiveStyleKey = projectorStyleKey(effectiveStyle);

  useEffect(() => {
    const previousKey = lastStyleKeyRef.current;
    const previousStyle = lastStyleRef.current;

    lastStyleKeyRef.current = effectiveStyleKey;
    lastStyleRef.current = effectiveStyle;

    if (previousKey === null || previousStyle === null) {
      return;
    }
    if (previousKey === effectiveStyleKey) {
      return;
    }

    if (styleFadeTimerRef.current !== null) {
      window.clearTimeout(styleFadeTimerRef.current);
      styleFadeTimerRef.current = null;
    }
    if (styleFadeRafRef.current !== null) {
      cancelAnimationFrame(styleFadeRafRef.current);
      styleFadeRafRef.current = null;
    }

    setStyleFadeFrom(previousStyle);
    setStyleFadeOpacity(1);

    styleFadeRafRef.current = requestAnimationFrame(() => {
      styleFadeRafRef.current = requestAnimationFrame(() => {
        styleFadeRafRef.current = null;
        setStyleFadeOpacity(0);
      });
    });

    styleFadeTimerRef.current = window.setTimeout(() => {
      styleFadeTimerRef.current = null;
      setStyleFadeFrom(null);
      setStyleFadeOpacity(0);
    }, STYLE_FADE_MS + 30);
  }, [effectiveStyleKey, effectiveStyle]);

  const showVerseReference = effectiveStyle.show_verse_reference ?? true;
  const showVerseVersion = effectiveStyle.show_verse_version ?? true;
  const verseMetaPosition = effectiveStyle.verse_meta_position ?? "bottom";
  const verseMetaFontSize = effectiveStyle.verse_meta_font_size ?? 100;

  const showHymn = Boolean(hymnSlide && !state.is_blanked);
  const showVerse = Boolean(!hymnSlide && state.verse && !state.is_blanked);
  const slideImageUrl =
    showHymn && hymnSlide?.use_slide_image && hymnSlide.image_file
      ? resolveHymnalSlideImageUrl(
          hymnSlide.image_file,
          hymnSlide.media_revision
        )
      : null;
  const showSlideImage = Boolean(
    slideImageUrl && failedImageUrl !== slideImageUrl
  );

  useEffect(() => {
    if (imageFadeTimerRef.current !== null) {
      window.clearTimeout(imageFadeTimerRef.current);
      imageFadeTimerRef.current = null;
    }
    if (imageFadeRafRef.current !== null) {
      cancelAnimationFrame(imageFadeRafRef.current);
      imageFadeRafRef.current = null;
    }

    if (!showSlideImage || !slideImageUrl) {
      setBaseImageUrl(null);
      setIncomingImageUrl(null);
      setIncomingVisible(false);
      return;
    }

    if (!baseImageUrl) {
      setBaseImageUrl(slideImageUrl);
      setIncomingImageUrl(null);
      setIncomingVisible(false);
      return;
    }

    if (slideImageUrl === baseImageUrl) {
      setIncomingImageUrl(null);
      setIncomingVisible(false);
      return;
    }

    setIncomingImageUrl(slideImageUrl);
    setIncomingVisible(false);
  }, [slideImageUrl, showSlideImage, baseImageUrl]);

  function handleIncomingImageLoad(
    loadedUrl: string,
    imgEl: HTMLImageElement
  ) {
    const commit = () => {
      if (loadedUrl !== slideImageUrl) return;
      if (!slideFadeTransition) {
        setBaseImageUrl(loadedUrl);
        setIncomingImageUrl(null);
        setIncomingVisible(false);
        return;
      }
      if (imageFadeRafRef.current !== null) {
        cancelAnimationFrame(imageFadeRafRef.current);
      }
      imageFadeRafRef.current = requestAnimationFrame(() => {
        imageFadeRafRef.current = null;
        setIncomingVisible(true);
      });
      if (imageFadeTimerRef.current !== null) {
        window.clearTimeout(imageFadeTimerRef.current);
      }
      imageFadeTimerRef.current = window.setTimeout(() => {
        imageFadeTimerRef.current = null;
        setBaseImageUrl(loadedUrl);
        setIncomingImageUrl(null);
        setIncomingVisible(false);
      }, SLIDE_FADE_MS + 20);
    };

    if (typeof imgEl.decode === "function") {
      imgEl.decode().catch(() => {}).finally(commit);
    } else {
      commit();
    }
  }

  useLayoutEffect(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (
      !container ||
      !textEl ||
      state.is_blanked ||
      showSlideImage ||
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
    footerFontSize,
    showHymnNumber,
    showCurrentStanza,
    showVerseReference,
    showVerseVersion,
    verseMetaPosition,
    verseMetaFontSize,
    showSlideImage,
    state.is_blanked,
    resizeTick,
  ]);

  const bgVideoUrl = resolveBackgroundVideoUrl(effectiveStyle.background_video);
  const hasBgVideo = Boolean(bgVideoUrl && failedVideoUrl !== bgVideoUrl);
  const hasBgImage = Boolean(!hasBgVideo && effectiveStyle.background_image);
  const hasBgMedia = hasBgVideo || hasBgImage;
  const mediaFilter = `blur(${effectiveStyle.bg_blur}px) brightness(${effectiveStyle.bg_brightness}%) contrast(${effectiveStyle.bg_contrast}%) saturate(${effectiveStyle.bg_saturate}%)`;
  const textShadow = hasBgMedia ? "0 3px 18px rgba(0, 0, 0, 0.55)" : "none";

  const fadingStyle = styleFadeFrom;
  const fadingBgVideoUrl = resolveBackgroundVideoUrl(fadingStyle?.background_video);
  const fadingHasBgVideo = Boolean(
    fadingStyle && fadingBgVideoUrl && failedVideoUrl !== fadingBgVideoUrl
  );
  const fadingHasBgImage = Boolean(
    fadingStyle && !fadingHasBgVideo && fadingStyle.background_image
  );
  const fadingHasBgMedia = fadingHasBgVideo || fadingHasBgImage;
  const fadingMediaFilter = fadingStyle
    ? `blur(${fadingStyle.bg_blur}px) brightness(${fadingStyle.bg_brightness}%) contrast(${fadingStyle.bg_contrast}%) saturate(${fadingStyle.bg_saturate}%)`
    : "none";
  const showStyleFade = Boolean(fadingStyle);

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

  const verseMetaText =
    showVerse && state.verse
      ? [
          showVerseReference ? state.verse.reference : null,
          showVerseVersion && state.verse.version_id
            ? state.verse.version_id
            : null,
        ]
          .filter(Boolean)
          .join(" · ") || null
      : null;

  const verseMetaElement = verseMetaText ? (
    <div
      className={`relative z-10 shrink-0 text-center ${
        verseMetaPosition === "top" ? "mb-6" : "mt-6"
      }`}
    >
      <p
        style={{
          fontSize: `calc(clamp(20px, 2.4vw, 42px) * ${verseMetaFontSize / 100})`,
          textShadow: hasBgMedia ? "0 2px 12px rgba(0, 0, 0, 0.55)" : "none",
        }}
        className="font-bold tracking-wide opacity-85"
      >
        {verseMetaText}
      </p>
    </div>
  ) : null;

  const hymnSlideAnimKey =
    hymnSlide && slideFadeTransition
      ? `${hymnSlide.hymn_number}-${hymnSlide.slide_index}`
      : undefined;

  return (
    <div
      style={{
        backgroundColor: effectiveStyle.background_color,
        color: effectiveStyle.text_color,
        fontFamily: effectiveStyle.font_family,
        transition: `background-color ${STYLE_FADE_MS}ms ease-in-out, color ${STYLE_FADE_MS}ms ease-in-out`,
      }}
      className="relative flex h-screen w-screen select-none flex-col overflow-hidden px-[6vw] py-[6vh]"
    >
      <style>{`@keyframes projectorSlideFadeIn { from { opacity: 0; } to { opacity: 1; } }`}</style>

      {state.is_blanked && hymnSlide?.use_slide_image && (
        <div className="absolute inset-0 z-20 bg-black" />
      )}

      {showSlideImage && baseImageUrl && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black">
          <img
            src={baseImageUrl}
            alt=""
            onError={() => setFailedImageUrl(baseImageUrl)}
            className="absolute inset-0 h-full w-full object-contain"
          />
          {incomingImageUrl && (
            <img
              key={incomingImageUrl}
              src={incomingImageUrl}
              alt=""
              onLoad={(e) =>
                handleIncomingImageLoad(incomingImageUrl, e.currentTarget)
              }
              onError={() => setFailedImageUrl(incomingImageUrl)}
              style={{
                opacity: incomingVisible ? 1 : 0,
                transition: slideFadeTransition
                  ? `opacity ${SLIDE_FADE_MS}ms ease-in-out`
                  : "none",
              }}
              className="absolute inset-0 h-full w-full object-contain"
            />
          )}
        </div>
      )}

      {!showSlideImage && hasBgVideo && bgVideoUrl && (
        <>
          <BackgroundVideoLayer
            src={bgVideoUrl}
            loop={effectiveStyle.bg_video_loop ?? true}
            fade={effectiveStyle.bg_video_fade ?? true}
            filter={mediaFilter}
            onError={() => setFailedVideoUrl(bgVideoUrl)}
          />
          <div
            style={{
              backgroundColor: `rgba(0, 0, 0, ${effectiveStyle.bg_overlay_opacity / 100})`,
              zIndex: 3,
            }}
            className="pointer-events-none absolute inset-0"
          />
        </>
      )}

      {!showSlideImage && hasBgImage && effectiveStyle.background_image && (
        <>
          <img
            src={effectiveStyle.background_image}
            alt=""
            style={{ filter: mediaFilter }}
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

      {showStyleFade && fadingStyle && !showSlideImage && (
        <div
          aria-hidden="true"
          style={{
            opacity: styleFadeOpacity,
            transition: `opacity ${STYLE_FADE_MS}ms ease-in-out`,
            zIndex: 4,
          }}
          className="pointer-events-none absolute inset-0"
        >
          <div
            className="absolute inset-0"
            style={{ backgroundColor: fadingStyle.background_color }}
          />

          {fadingHasBgVideo && fadingBgVideoUrl && (
            <>
              <BackgroundVideoLayer
                src={fadingBgVideoUrl}
                loop={fadingStyle.bg_video_loop ?? true}
                fade={false}
                filter={fadingMediaFilter}
                onError={() => setFailedVideoUrl(fadingBgVideoUrl)}
              />
              <div
                style={{
                  backgroundColor: `rgba(0, 0, 0, ${fadingStyle.bg_overlay_opacity / 100})`,
                  zIndex: 3,
                }}
                className="pointer-events-none absolute inset-0"
              />
            </>
          )}

          {fadingHasBgImage && fadingStyle.background_image && (
            <>
              <img
                src={fadingStyle.background_image}
                alt=""
                style={{ filter: fadingMediaFilter }}
                className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover"
              />
              <div
                style={{
                  backgroundColor: `rgba(0, 0, 0, ${fadingStyle.bg_overlay_opacity / 100})`,
                }}
                className="pointer-events-none absolute inset-0"
              />
            </>
          )}

          {!fadingHasBgMedia && (
            <div
              className="absolute inset-0"
              style={{ backgroundColor: fadingStyle.background_color }}
            />
          )}
        </div>
      )}

      {verseMetaPosition === "top" && verseMetaElement}

      <div
        ref={containerRef}
        className="relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-hidden"
      >
        {showHymn && !showSlideImage && hymnSlide && hymnSlide.kind === "cover" && (
          <div
            key={hymnSlideAnimKey}
            ref={textRef}
            style={{
              fontSize: `${fittedFontSize}px`,
              lineHeight: 1.2,
              textAlign: hymnTextAlign,
              textShadow,
              animation: slideFadeTransition
                ? `projectorSlideFadeIn ${SLIDE_FADE_MS}ms ease-in-out`
                : undefined,
            }}
            className={`flex w-full flex-col gap-[0.35em] break-words ${
              hymnTextAlign === "left"
                ? "items-start justify-center"
                : hymnTextAlign === "right"
                ? "items-end justify-center"
                : "items-center justify-center"
            }`}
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

        {showHymn && !showSlideImage && hymnSlide && hymnSlide.kind !== "cover" && (
          <div
            key={hymnSlideAnimKey}
            ref={textRef}
            style={{
              fontSize: `${fittedFontSize}px`,
              lineHeight: 1.32,
              textAlign: hymnTextAlign,
              textShadow,
              animation: slideFadeTransition
                ? `projectorSlideFadeIn ${SLIDE_FADE_MS}ms ease-in-out`
                : undefined,
            }}
            className="w-full break-words font-semibold tracking-tight"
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
                {showCurrentStanza && (
                  <p style={{ fontSize: "0.55em" }} className="opacity-75">
                    {hymnSlide.label}
                  </p>
                )}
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

      {showHymn && !showSlideImage && hymnSlide && hymnFooterText && (
        <footer className="relative z-10 mt-6 shrink-0 text-center">
          <p
            style={{
              fontSize: `calc(clamp(18px, 2.2vw, 38px) * ${footerFontSize / 100})`,
              textShadow: hasBgMedia
                ? "0 2px 12px rgba(0, 0, 0, 0.55)"
                : "none",
            }}
            className="font-bold tracking-wide opacity-85"
          >
            {hymnFooterText}
          </p>
        </footer>
      )}

      {verseMetaPosition === "bottom" && verseMetaElement}
    </div>
  );
}
