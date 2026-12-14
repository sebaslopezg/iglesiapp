import { useEffect, useRef, useState } from "react";

interface BackgroundVideoLayerProps {
  src: string;
  loop: boolean;
  fade: boolean;
  filter?: string;
  className?: string;
  onError?: () => void;
}

const MAX_CROSSFADE_MS = 900;

export function BackgroundVideoLayer({
  src,
  loop,
  fade,
  filter,
  className = "pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover",
  onError,
}: BackgroundVideoLayerProps) {
  const singleRef = useRef<HTMLVideoElement | null>(null);
  const videoARef = useRef<HTMLVideoElement | null>(null);
  const videoBRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const swapTimerRef = useRef<number | null>(null);
  const crossfadingRef = useRef(false);

  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const [isCrossfading, setIsCrossfading] = useState(false);
  const [fadeDurationMs, setFadeDurationMs] = useState(MAX_CROSSFADE_MS);

  const useDualCrossfade = loop && fade;

  useEffect(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (swapTimerRef.current !== null) {
      window.clearTimeout(swapTimerRef.current);
      swapTimerRef.current = null;
    }
    crossfadingRef.current = false;
    setActiveSlot(0);
    setIsCrossfading(false);

    if (useDualCrossfade) {
      const primary = videoARef.current;
      const secondary = videoBRef.current;
      if (secondary) {
        secondary.pause();
        secondary.currentTime = 0;
      }
      if (primary) {
        primary.currentTime = 0;
        primary.play().catch(() => {});
      }
    } else {
      const el = singleRef.current;
      if (el && el.paused && loop) {
        el.play().catch(() => {});
      }
    }
  }, [src, loop, fade, useDualCrossfade]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (swapTimerRef.current !== null) {
        window.clearTimeout(swapTimerRef.current);
      }
    };
  }, []);

  function startCrossfade(fromSlot: 0 | 1, durationMs: number) {
    const outgoing = fromSlot === 0 ? videoARef.current : videoBRef.current;
    const incoming = fromSlot === 0 ? videoBRef.current : videoARef.current;
    if (!outgoing || !incoming) return;

    crossfadingRef.current = true;
    setFadeDurationMs(durationMs);

    incoming.currentTime = 0;
    incoming.play().catch(() => {});

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setIsCrossfading(true);
    });

    if (swapTimerRef.current !== null) {
      window.clearTimeout(swapTimerRef.current);
    }
    swapTimerRef.current = window.setTimeout(() => {
      swapTimerRef.current = null;
      outgoing.pause();
      outgoing.currentTime = 0;
      setActiveSlot(fromSlot === 0 ? 1 : 0);
      setIsCrossfading(false);
      crossfadingRef.current = false;
    }, durationMs + 40);
  }

  function handleSlotTimeUpdate(slot: 0 | 1) {
    if (!useDualCrossfade || slot !== activeSlot || crossfadingRef.current) {
      return;
    }
    const el = slot === 0 ? videoARef.current : videoBRef.current;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0.8) return;

    const crossfadeSec = Math.min(MAX_CROSSFADE_MS / 1000, el.duration * 0.35);
    const remaining = el.duration - el.currentTime;
    if (remaining <= crossfadeSec + 0.08) {
      const effectiveMs = Math.max(
        250,
        Math.min(MAX_CROSSFADE_MS, Math.round(crossfadeSec * 1000))
      );
      startCrossfade(slot, effectiveMs);
    }
  }

  function handleSlotEnded(slot: 0 | 1) {
    if (!useDualCrossfade || slot !== activeSlot) return;
    if (!crossfadingRef.current) {
      startCrossfade(slot, 350);
    }
  }

  if (!useDualCrossfade) {
    return (
      <video
        ref={singleRef}
        src={src}
        muted
        autoPlay
        playsInline
        loop={loop}
        onError={onError}
        style={{ filter }}
        className={className}
      />
    );
  }

  const slotAIsActive = activeSlot === 0;
  const slotBIsActive = activeSlot === 1;

  return (
    <>
      <video
        ref={videoARef}
        src={src}
        muted
        autoPlay
        playsInline
        preload="auto"
        onTimeUpdate={() => handleSlotTimeUpdate(0)}
        onEnded={() => handleSlotEnded(0)}
        onError={onError}
        style={{
          filter,
          zIndex: slotAIsActive ? 1 : 2,
          opacity: slotAIsActive ? 1 : isCrossfading ? 1 : 0,
          transition:
            !slotAIsActive && isCrossfading
              ? `opacity ${fadeDurationMs}ms ease-in-out`
              : "none",
        }}
        className={className}
      />
      <video
        ref={videoBRef}
        src={src}
        muted
        playsInline
        preload="auto"
        onTimeUpdate={() => handleSlotTimeUpdate(1)}
        onEnded={() => handleSlotEnded(1)}
        onError={onError}
        style={{
          filter,
          zIndex: slotBIsActive ? 1 : 2,
          opacity: slotBIsActive ? 1 : isCrossfading ? 1 : 0,
          transition:
            !slotBIsActive && isCrossfading
              ? `opacity ${fadeDurationMs}ms ease-in-out`
              : "none",
        }}
        className={className}
      />
    </>
  );
}
