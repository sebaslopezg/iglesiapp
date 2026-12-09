export interface ShortcutsConfig {
  navEnabled: boolean;
  prevVerseShortcut: string;
  nextVerseShortcut: string;
  presenterEnabled: boolean;
  showVerseShortcut: string;
}

export const DEFAULT_SHORTCUTS_CONFIG: ShortcutsConfig = {
  navEnabled: true,
  prevVerseShortcut: "Ctrl+ArrowLeft",
  nextVerseShortcut: "Ctrl+ArrowRight",
  presenterEnabled: true,
  showVerseShortcut: "Ctrl+Enter",
};

export interface ForwardedKeyEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export const MODIFIER_KEYS = new Set(["Control", "Alt", "Shift", "Meta"]);

export function eventToShortcutString(event: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;

  const parts: string[] = [];
  if (event.ctrlKey) parts.push("Ctrl");
  if (event.altKey) parts.push("Alt");
  if (event.shiftKey) parts.push("Shift");
  if (event.metaKey) parts.push("Meta");

  const key = event.key.length === 1 ? event.key.toUpperCase() : event.key;
  parts.push(key);
  return parts.join("+");
}

export function matchesShortcut(
  event: KeyboardEvent,
  shortcut: string
): boolean {
  if (!shortcut) return false;
  const captured = eventToShortcutString(event);
  if (!captured) return false;
  return captured.toLowerCase() === shortcut.toLowerCase();
}

export function formatShortcutLabel(shortcut: string): string {
  if (!shortcut) return "Sin asignar";
  return shortcut
    .split("+")
    .map((part) => {
      if (part === "ArrowLeft") return "←";
      if (part === "ArrowRight") return "→";
      if (part === "ArrowUp") return "↑";
      if (part === "ArrowDown") return "↓";
      if (part === "PageUp") return "RePág";
      if (part === "PageDown") return "AvPág";
      if (part === " ") return "Espacio";
      return part;
    })
    .join(" + ");
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}
