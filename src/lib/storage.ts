import { get, set } from "idb-keyval";
import type { Solve } from "./stats";
import { PUZZLES, type Puzzle } from "./puzzles";
import { DEFAULT_KEYS, type KeyBindings } from "@/components/cubelab/keyboard";

export interface Settings {
  controls: "easy" | "precise";
  rigidRotation: boolean;
  inspection: boolean;
  timerOnly: boolean;
  puzzle: Puzzle;
  focusMode: boolean;
  holdToStart: boolean;
  timeFormat: "mm" | "ss";
  sound: boolean;
  haptics: boolean;
  theme: "dark" | "light";
  sensitivity: number;
  speed: number;
  keys: KeyBindings;
  profiles: PracticeProfile[];
  activeProfileId: string;
}

export interface PracticeProfile {
  id: string;
  name: string;
}

export const DEFAULT_PROFILE: PracticeProfile = { id: "session-1", name: "Session 1" };

export const DEFAULT_SETTINGS: Settings = {
  controls: "easy",
  rigidRotation: false,
  inspection: false,
  timerOnly: false,
  puzzle: "3x3x3",
  focusMode: true,
  holdToStart: true,
  timeFormat: "mm",
  sound: true,
  haptics: true,
  theme: "dark",
  sensitivity: 1,
  speed: 1,
  keys: DEFAULT_KEYS,
  profiles: [{ ...DEFAULT_PROFILE }],
  activeProfileId: DEFAULT_PROFILE.id,
};

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = { ...DEFAULT_SETTINGS, ...((await get("cubelab:settings")) ?? {}) } as Settings & { showMovePanel?: boolean };
    delete raw.showMovePanel;
    if (raw.controls !== "easy" && raw.controls !== "precise") raw.controls = "easy";
    if (!PUZZLES.some((p) => p.id === raw.puzzle)) raw.puzzle = "3x3x3";
    raw.keys = { ...DEFAULT_KEYS, ...(raw.keys ?? {}) };
    const profiles = Array.isArray(raw.profiles)
      ? raw.profiles.filter((profile): profile is PracticeProfile =>
          !!profile && typeof profile.id === "string" && profile.id.length > 0 && typeof profile.name === "string" && profile.name.trim().length > 0,
        )
      : [];
    raw.profiles = profiles.length ? profiles : [{ ...DEFAULT_PROFILE }];
    if (!raw.profiles.some((profile) => profile.id === raw.activeProfileId)) {
      raw.activeProfileId = raw.profiles[0]?.id ?? DEFAULT_PROFILE.id;
    }
    return raw;
  } catch {
    return DEFAULT_SETTINGS;
  }
}
export const saveSettings = (s: Settings) => set("cubelab:settings", s).catch(() => {});

export async function loadSolves(): Promise<Solve[]> {
  try {
    return (await get("cubelab:solves")) ?? [];
  } catch {
    return [];
  }
}
export const saveSolves = (s: Solve[]) => set("cubelab:solves", s).catch(() => {});
