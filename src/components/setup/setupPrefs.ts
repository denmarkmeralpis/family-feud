import { DEFAULT_CONFIG, LENGTH_PRESETS, MAX_TEAM_NAME } from '../../game/config';

export const SETUP_STORAGE_KEY = 'ff.setup.v1';

/** The last-used setup, remembered as a convenience. */
export interface SetupPrefs {
  teamNames: [string, string];
  presetId: string;
  packId: string;
  fastMoney: boolean;
  fastMoneyTarget: number;
  fastMoneySeconds: [number, number];
}

export const FM_TARGET_RANGE = { min: 50, max: 500 } as const;
export const FM_SECONDS_RANGE = { min: 5, max: 120 } as const;

const DEFAULT_PRESET =
  LENGTH_PRESETS.find((p) => p.mode === DEFAULT_CONFIG.mode && p.multipliers.join() === DEFAULT_CONFIG.multipliers.join()) ??
  LENGTH_PRESETS[0];

export const DEFAULT_PREFS: SetupPrefs = {
  teamNames: ['', ''],
  presetId: DEFAULT_PRESET.id,
  packId: DEFAULT_CONFIG.packId,
  fastMoney: DEFAULT_CONFIG.fastMoney,
  fastMoneyTarget: DEFAULT_CONFIG.fastMoneyTarget,
  fastMoneySeconds: DEFAULT_CONFIG.fastMoneySeconds,
};

function intIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function name(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, MAX_TEAM_NAME) : '';
}

/** Saved prefs merged over defaults, or null when nothing usable is stored. Never throws. */
export function loadSetupPrefs(): SetupPrefs | null {
  try {
    const raw = globalThis.localStorage?.getItem(SETUP_STORAGE_KEY);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const d = data as Record<string, unknown>;
    const names = Array.isArray(d.teamNames) ? d.teamNames : [];
    const seconds = Array.isArray(d.fastMoneySeconds) ? d.fastMoneySeconds : [];
    const { min: sMin, max: sMax } = FM_SECONDS_RANGE;
    return {
      teamNames: [name(names[0]), name(names[1])],
      presetId: LENGTH_PRESETS.some((p) => p.id === d.presetId) ? (d.presetId as string) : DEFAULT_PREFS.presetId,
      packId: typeof d.packId === 'string' ? d.packId : DEFAULT_PREFS.packId,
      fastMoney: typeof d.fastMoney === 'boolean' ? d.fastMoney : DEFAULT_PREFS.fastMoney,
      fastMoneyTarget: intIn(d.fastMoneyTarget, FM_TARGET_RANGE.min, FM_TARGET_RANGE.max, DEFAULT_PREFS.fastMoneyTarget),
      fastMoneySeconds: [
        intIn(seconds[0], sMin, sMax, DEFAULT_PREFS.fastMoneySeconds[0]),
        intIn(seconds[1], sMin, sMax, DEFAULT_PREFS.fastMoneySeconds[1]),
      ],
    };
  } catch {
    return null;
  }
}

export function saveSetupPrefs(prefs: SetupPrefs): void {
  try {
    globalThis.localStorage?.setItem(SETUP_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage is a convenience here; a blocked or full store is fine.
  }
}
