import type { Answer } from '../../game/types';
import { FitText } from './FitText';

export const BOARD_SLOTS = 8;

interface AnswerTileProps {
  /** 1-based slot number. */
  number: number;
  answer: Answer | undefined;
  revealed: boolean;
}

/** One slot. The flip is a CSS transition on the revealed class, so mounting never animates. */
export function AnswerTile({ number, answer, revealed }: AnswerTileProps) {
  if (!answer) return <div className="board-tile board-tile--empty" aria-hidden />;
  return (
    <div className={`board-tile ${revealed ? 'board-tile--revealed' : ''}`}>
      <div className="board-tile__card">
        <div className="board-tile__face board-tile__face--front">
          <span className="board-tile__number">{number}</span>
        </div>
        <div className="board-tile__face board-tile__face--back">
          <div className="board-tile__answer">
            <FitText text={answer.text.toUpperCase()} max={58} min={26} />
          </div>
          <div className="board-tile__points">{answer.points}</div>
        </div>
      </div>
    </div>
  );
}

/** 2 columns × 4 rows, filled column-major (1–4 left, 5–8 right). */
export function AnswerGrid({ answers, revealed }: { answers: Answer[]; revealed: boolean[] }) {
  return (
    <div className="board-answers">
      {Array.from({ length: BOARD_SLOTS }, (_, i) => (
        <AnswerTile key={i} number={i + 1} answer={answers[i]} revealed={!!revealed[i]} />
      ))}
    </div>
  );
}
