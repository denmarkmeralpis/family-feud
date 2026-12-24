import { FitText } from './FitText';

interface QuestionBarProps {
  prompt: string;
  visible: boolean;
  roundNumber: number;
  /** e.g. "DOUBLE POINTS"; null for single rounds. */
  pointsLabel: string | null;
}

/** Crossfades between the round card and the survey prompt. */
export function QuestionBar({ prompt, visible, roundNumber, pointsLabel }: QuestionBarProps) {
  return (
    <div className={`board-question ${visible ? 'board-question--visible' : ''}`}>
      <div className="board-question__layer board-question__card" aria-hidden={visible}>
        <span className="board-question__round">ROUND {roundNumber}</span>
        {pointsLabel && <span className="board-question__mult">{pointsLabel}</span>}
      </div>
      <div className="board-question__layer board-question__prompt" aria-hidden={!visible}>
        <FitText text={prompt} max={60} min={30} lines={2} lineHeight={1.14} align="center" />
      </div>
    </div>
  );
}
