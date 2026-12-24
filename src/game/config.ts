import type { GameConfig, GameMode } from './types';

export const MIN_ANSWERS = 3;
export const MAX_ANSWERS = 8;
export const FAST_MONEY_QUESTION_COUNT = 5;
export const MAX_TEAM_NAME = 30;

export interface LengthPreset {
  id: string;
  label: string;
  description: string;
  mode: GameMode;
  multipliers: number[];
  targetScore: number;
}

export const LENGTH_PRESETS: LengthPreset[] = [
  {
    id: 'quick',
    label: 'Quick',
    description: '3 rounds · single, single, double',
    mode: 'rounds',
    multipliers: [1, 1, 2],
    targetScore: 0,
  },
  {
    id: 'classic',
    label: 'Classic',
    description: '4 rounds · single, single, double, triple',
    mode: 'rounds',
    multipliers: [1, 1, 2, 3],
    targetScore: 0,
  },
  {
    id: 'long',
    label: 'Long',
    description: '6 rounds · building up to triple',
    mode: 'rounds',
    multipliers: [1, 1, 1, 2, 2, 3],
    targetScore: 0,
  },
  {
    id: 'first-to-300',
    label: 'First to 300',
    description: 'Play until a team reaches 300 · triple from round 4',
    mode: 'target',
    multipliers: [1, 1, 2, 3],
    targetScore: 300,
  },
];

export const DEFAULT_CONFIG: GameConfig = {
  teamNames: ['Team 1', 'Team 2'],
  mode: 'rounds',
  multipliers: [1, 1, 2, 3],
  targetScore: 300,
  fastMoney: true,
  fastMoneyTarget: 200,
  fastMoneySeconds: [20, 25],
  packId: 'classic',
  packName: 'Classic',
};

/** Questions a pack needs for a game with this config (rounds + Fast Money). */
export function requiredQuestions(config: GameConfig): number {
  const rounds = config.mode === 'rounds' ? config.multipliers.length : 6;
  return rounds + (config.fastMoney ? FAST_MONEY_QUESTION_COUNT : 0);
}
