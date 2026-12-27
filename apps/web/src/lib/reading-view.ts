/** Display settings for the lesson page and the downloaded file. */
export const READING_VIEW_GROUPS = [
  {
    name: "size",
    label: "Size",
    options: [
      { value: "100", label: "100%" },
      { value: "130", label: "130%" },
      { value: "160", label: "160%" },
      { value: "200", label: "200%" },
    ],
  },
  {
    name: "contrast",
    label: "Contrast",
    options: [
      { value: "standard", label: "Standard" },
      { value: "light", label: "Black on white" },
      { value: "dark", label: "White on black" },
    ],
  },
  {
    name: "font",
    label: "Font",
    options: [
      { value: "standard", label: "Standard" },
      { value: "atkinson", label: "Atkinson Hyperlegible" },
      { value: "opendyslexic", label: "OpenDyslexic" },
    ],
  },
  {
    name: "spacing",
    label: "Spacing",
    options: [
      { value: "standard", label: "Standard" },
      { value: "wide", label: "Wide" },
    ],
  },
] as const;

type Group = (typeof READING_VIEW_GROUPS)[number];
export type ReadingViewSetting = Group["name"];
export type ReadingView = {
  [G in Group as G["name"]]: G["options"][number]["value"];
};

export const DEFAULT_READING_VIEW: ReadingView = {
  size: "100",
  contrast: "standard",
  font: "standard",
  spacing: "standard",
};

export const READING_VIEW_STORAGE_KEY = "equaldoc_reading_view";
const CHANGE_EVENT = "equaldoc-reading-view-change";

/** Unknown or damaged values fall back to the default, one setting at a time. */
export function parseReadingView(raw: string | null): ReadingView {
  let saved: Record<string, unknown> = {};
  try {
    saved = Object(JSON.parse(raw ?? "{}"));
  } catch {
    // Damaged value: use the defaults
  }
  return Object.fromEntries(
    READING_VIEW_GROUPS.map((group) => [
      group.name,
      group.options.some((option) => option.value === saved[group.name])
        ? saved[group.name]
        : DEFAULT_READING_VIEW[group.name],
    ])
  ) as ReadingView;
}

// Used when the browser blocks storage, so the menu still works until the page is closed.
let unsaved: string | null = null;

export function readReadingView(): string | null {
  try {
    return window.localStorage.getItem(READING_VIEW_STORAGE_KEY) ?? unsaved;
  } catch {
    return unsaved;
  }
}

export function writeReadingView(view: ReadingView) {
  const raw = JSON.stringify(view);
  try {
    window.localStorage.setItem(READING_VIEW_STORAGE_KEY, raw);
    unsaved = null;
  } catch {
    unsaved = raw;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeReadingView(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}
