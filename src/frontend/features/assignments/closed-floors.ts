import { useSyncExternalStore } from "react";

// Which floors a user closed, kept in their browser.
const changed = "rhms-floors";
const keyOf = (userId: string) => "rhms-floors:" + userId;

function read(userId: string) {
  try {
    return localStorage.getItem(keyOf(userId)) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener("storage", notify);
  };
}

function parse(text: string): string[] {
  try {
    const list: unknown = JSON.parse(text);
    return Array.isArray(list)
      ? list.filter((item) => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function useClosedFloors(userId: string) {
  const text = useSyncExternalStore(
    subscribe,
    () => read(userId),
    () => "[]",
  );
  const closed = parse(text);
  const toggle = (floor: string) => {
    const next = closed.includes(floor)
      ? closed.filter((item) => item !== floor)
      : [...closed, floor];
    try {
      localStorage.setItem(keyOf(userId), JSON.stringify(next));
    } catch {
      // Storage is off: floors open again on the next visit.
    }
    window.dispatchEvent(new Event(changed));
  };
  return { closed, toggle };
}
