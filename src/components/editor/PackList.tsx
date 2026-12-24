import type { QuestionPack } from '../../game/types';
import { playableQuestionCount } from '../../data/packStorage';
import { LockIcon } from './icons';

interface Props {
  builtIn: QuestionPack[];
  custom: QuestionPack[];
  selectedId: string | null;
  onSelect(id: string): void;
}

function PackItem({ pack, selected, onSelect }: { pack: QuestionPack; selected: boolean; onSelect(id: string): void }) {
  const playable = playableQuestionCount(pack);
  const problems = pack.questions.length - playable;
  return (
    <li>
      <button
        type="button"
        className={`editor-packs__item${selected ? ' is-selected' : ''}`}
        aria-current={selected ? 'true' : undefined}
        onClick={() => onSelect(pack.id)}
      >
        {pack.builtIn && <LockIcon className="editor-packs__lock" width={13} height={13} />}
        <span className="editor-packs__name">{pack.name.trim() || 'Untitled pack'}</span>
        {problems > 0 && (
          <span className="editor-packs__flag" title={`${problems} question${problems === 1 ? '' : 's'} need fixing`}>
            {problems}
          </span>
        )}
        <span className="editor-packs__count" title={`${pack.questions.length} questions, ${playable} playable`}>
          {pack.questions.length}
        </span>
      </button>
    </li>
  );
}

export function PackList({ builtIn, custom, selectedId, onSelect }: Props) {
  return (
    <nav className="editor-packs" aria-label="Question packs">
      {builtIn.length > 0 && (
        <>
          <h2 className="editor-packs__heading">Built-in</h2>
          <ul className="editor-packs__list">
            {builtIn.map((p) => (
              <PackItem key={p.id} pack={p} selected={p.id === selectedId} onSelect={onSelect} />
            ))}
          </ul>
        </>
      )}
      <h2 className="editor-packs__heading">Your packs</h2>
      {custom.length > 0 ? (
        <ul className="editor-packs__list">
          {custom.map((p) => (
            <PackItem key={p.id} pack={p} selected={p.id === selectedId} onSelect={onSelect} />
          ))}
        </ul>
      ) : (
        <p className="editor-packs__empty ui-muted">None yet. Create one, duplicate a built-in pack, or import JSON.</p>
      )}
    </nav>
  );
}
