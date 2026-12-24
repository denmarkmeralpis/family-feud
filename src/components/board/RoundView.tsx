import { multiplierLabel, otherTeam, teamName } from '../../game/selectors';
import type { GameState, Round, TeamIndex } from '../../game/types';
import { AnswerGrid } from './AnswerTile';
import { BankBox } from './BankBox';
import { Marquee } from './Marquee';
import { QuestionBar } from './QuestionBar';
import { RoundBanner } from './RoundBanner';
import { StrikeRow } from './StrikeRow';
import { TeamPlate, type PlateMode } from './TeamPlate';

function plateMode(round: Round, team: TeamIndex): PlateMode {
  const { phase, control, winner } = round;
  if (phase === 'play') return control === team ? 'playing' : 'idle';
  if (phase === 'steal') return control !== null && otherTeam(control) === team ? 'stealing' : 'idle';
  if (phase === 'done') return winner === team ? 'winner' : 'idle';
  return 'idle';
}

export function RoundView({ state, round }: { state: GameState; round: Round }) {
  const mult = round.multiplier;
  const multName = multiplierLabel(mult).toUpperCase();
  const bankLabel = mult > 1 ? `ROUND ${round.number} · ${multName}` : `ROUND ${round.number}`;
  const pointsLabel = mult > 1 ? `${multName} POINTS` : null;
  const showStrikes = round.phase === 'play' || round.phase === 'steal';

  return (
    <div className={`board-round board-round--${round.phase}`}>
      <div className="board-round__top">
        <TeamPlate
          name={teamName(state, 0)}
          score={state.teams[0].score}
          side="left"
          mode={plateMode(round, 0)}
          awarded={round.awarded}
        />
        <BankBox label={bankLabel} bank={round.bank} />
        <TeamPlate
          name={teamName(state, 1)}
          score={state.teams[1].score}
          side="right"
          mode={plateMode(round, 1)}
          awarded={round.awarded}
        />
      </div>

      <QuestionBar
        prompt={round.question.prompt}
        visible={round.questionVisible}
        roundNumber={round.number}
        pointsLabel={pointsLabel}
      />

      <Marquee className="board-round__board">
        <AnswerGrid key={round.question.id} answers={round.question.answers} revealed={round.revealed} />
      </Marquee>

      <div className="board-round__bottom">
        {round.phase === 'faceoff' && <div className="board-round__faceoff">FACE-OFF</div>}
        {showStrikes && <StrikeRow strikes={round.strikes} />}
        {round.phase === 'done' && round.winner !== null && (
          <RoundBanner winner={teamName(state, round.winner)} points={round.awarded} />
        )}
      </div>
    </div>
  );
}
