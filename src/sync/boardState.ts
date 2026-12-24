// What a display receives. Displays can be anyone's device, so nothing the
// audience hasn't seen yet may leave the host.
import type { FastMoneyEntry, GameState } from '../game/types';

/** Blanks secrets instead of dropping them, so the board still knows how many tiles to draw. */
export function toBoardState(state: GameState): GameState {
  const { round, fastMoney } = state;
  return {
    ...state,
    pool: [],
    fastMoneyQuestions: [],
    round: round && {
      ...round,
      question: {
        ...round.question,
        prompt: round.questionVisible ? round.question.prompt : '',
        answers: round.question.answers.map((answer, i) => (round.revealed[i] ? answer : { text: '', points: 0 })),
      },
    },
    fastMoney: fastMoney && {
      ...fastMoney,
      questions: fastMoney.questions.map((q) => ({ ...q, prompt: '', answers: [] })),
      entries: [
        fastMoney.entries[0].map((e) => hideEntry(e, fastMoney.hideFirst)),
        fastMoney.entries[1].map((e) => hideEntry(e, false)),
      ],
    },
  };
}

function hideEntry(entry: FastMoneyEntry, covered: boolean): FastMoneyEntry {
  return {
    ...entry,
    text: entry.textShown && !covered ? entry.text : '',
    // Shown points stay even while covered: they're part of the total on the board.
    points: entry.pointsShown ? entry.points : 0,
    match: null,
  };
}

/** Moves a running countdown from the host's clock to this device's. */
export function shiftClock(state: GameState, offsetMs: number): GameState {
  const fm = state.fastMoney;
  if (!fm || fm.timer.startedAt === null) return state;
  return { ...state, fastMoney: { ...fm, timer: { ...fm.timer, startedAt: fm.timer.startedAt + offsetMs } } };
}
