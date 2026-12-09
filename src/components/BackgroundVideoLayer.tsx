import { useEffect, useRef, useState } from "react";

interface BackgroundVideoLayerProps {
  src: string;
  loop: boolean;
  fade: boolean;
  filter?: string;
  className?: string;
  onError?: () => void;
}

export function BackgroundVideoLayer({
  src,
  loop,
  fade,
  filter,
  className = "pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover",
  onError,
}: BackgroundVideoLayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [opacity, setOpacity] = useState(1);

  useEffect(() => {
    setOpacity(1);
    const el = videoRef.current;
    if (el && el.paused && loop) {
      el.play().catch(() => {});
    }
  }, [src, loop, fade]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  function handleTimeUpdate() {
    const el = videoRef.current;
    if (!el || !loop || !fade) return;
    if (
      Number.isFinite(el.duration) &&
      el.duration > 1.8 &&
      el.duration - el.currentTime <= 0.85
    ) {
      setOpacity(0);
    }
  }

  function handleEnded() {
    const el = videoRef.current;
    if (!el || !loop || !fade) return;
    setOpacity(0);
    el.currentTime = 0;
    el.play().catch(() => {});
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setOpacity(1);
    });
  }

  return (
    <video
      ref={videoRef}
      src={src}
      muted
      autoPlay
      playsInline
      loop={loop && !fade}
      onTimeUpdate={handleTimeUpdate}
      onEnded={handleEnded}
      onError={onError}
      style={{
        filter,
        opacity,
        transition: fade ? "opacity 700ms ease-in-out" : undefined,
      }}
      className={className}
    />
  );
}
