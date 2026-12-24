import { useCallback, useMemo, useState } from 'react';
import type { QuestionPack } from '../../game/types';
import { blankQuestion, questionIssues } from '../../data/packStorage';
import { QuestionCard, type QuestionUpdater } from './QuestionCard';
import { AlertIcon, LockIcon, PlusIcon } from './icons';

export type PackUpdater = (pack: QuestionPack) => QuestionPack;

interface Props {
  pack: QuestionPack;
  /** Omit for built-in packs, which are read-only. */
  onUpdate?: (id: string, update: PackUpdater) => void;
  onDelete?: (id: string) => void;
  onDuplicate: (pack: QuestionPack) => void;
  onExport: (pack: QuestionPack) => void;
  /** Just created: focus the name and open the first question. */
  fresh?: boolean;
}

const FILTER_FROM = 6;

export function PackEditor({ pack, onUpdate, onDelete, onDuplicate, onExport, fresh }: Props) {
  const readOnly = !onUpdate;
  const [expanded, setExpanded] = useState<Set<string>>(() =>
    fresh && pack.questions[0] ? new Set([pack.questions[0].id]) : new Set(),
  );
  const [focusId, setFocusId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // Snapshot of the questions that needed fixing when the filter was turned on,
  // so a question doesn't vanish the moment it's fixed.
  const [problemFilter, setProblemFilter] = useState<Set<string> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const stats = useMemo(() => {
    const errorIds = new Set<string>();
    let warnings = 0;
    for (const q of pack.questions) {
      const issues = questionIssues(q);
      if (issues.errors.length) errorIds.add(q.id);
      else if (issues.warnings.length) warnings++;
    }
    return { errorIds, warnings, playable: pack.questions.length - errorIds.size };
  }, [pack.questions]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return pack.questions
      .map((question, index) => ({ question, index }))
      .filter(({ question }) => {
        if (problemFilter && !problemFilter.has(question.id)) return false;
        if (!needle) return true;
        return (
          question.prompt.toLowerCase().includes(needle) ||
          question.answers.some((a) => a.text.toLowerCase().includes(needle))
        );
      });
  }, [pack.questions, query, problemFilter]);

  const packId = pack.id;
  const updateQuestion = useCallback(
    (qid: string, fn: QuestionUpdater) =>
      onUpdate?.(packId, (p) => ({ ...p, questions: p.questions.map((q) => (q.id === qid ? fn(q) : q)) })),
    [onUpdate, packId],
  );
  const deleteQuestion = useCallback(
    (qid: string) => onUpdate?.(packId, (p) => ({ ...p, questions: p.questions.filter((q) => q.id !== qid) })),
    [onUpdate, packId],
  );
  const toggle = useCallback(
    (qid: string) =>
      setExpanded((s) => {
        const next = new Set(s);
        if (!next.delete(qid)) next.add(qid);
        return next;
      }),
    [],
  );

  const addQuestion = () => {
    const q = blankQuestion();
    onUpdate?.(packId, (p) => ({ ...p, questions: [...p.questions, q] }));
    setExpanded((s) => new Set(s).add(q.id));
    setFocusId(q.id);
    setQuery('');
    setProblemFilter(null);
  };

  const allExpanded = visible.length > 0 && visible.every(({ question }) => expanded.has(question.id));
  const toggleAll = () =>
    setExpanded(allExpanded ? new Set() : new Set(visible.map(({ question }) => question.id)));

  const count = pack.questions.length;
  const problemCount = stats.errorIds.size;
  const toggleProblems = () => setProblemFilter((f) => (f ? null : new Set(stats.errorIds)));

  return (
    <section className="editor-pack" aria-label={`${pack.name} pack`}>
      <header className="editor-pack__header">
        {readOnly ? (
          <div className="editor-pack__titles">
            <span className="ui-badge editor-pack__lock">
              <LockIcon width={12} height={12} /> Built-in · read-only
            </span>
            <h1 className="editor-pack__name">{pack.name}</h1>
            {pack.description && <p className="editor-pack__desc ui-muted">{pack.description}</p>}
          </div>
        ) : (
          <div className="editor-pack__titles">
            <label className="ui-field">
              <span className="ui-label">Pack name</span>
              <input
                className={`ui-input editor-pack__name-input${pack.name.trim() ? '' : ' ui-input--invalid'}`}
                value={pack.name}
                maxLength={60}
                autoFocus={fresh}
                onFocus={(e) => fresh && e.target.select()}
                onChange={(e) => onUpdate(packId, (p) => ({ ...p, name: e.target.value }))}
                onBlur={(e) => {
                  const name = e.target.value.trim() || 'Untitled pack';
                  onUpdate(packId, (p) => ({ ...p, name }));
                }}
              />
            </label>
            <label className="ui-field">
              <span className="ui-label">Description</span>
              <textarea
                className="ui-textarea editor-pack__desc-input"
                value={pack.description}
                maxLength={200}
                rows={2}
                placeholder="Who is this pack for?"
                onChange={(e) => onUpdate(packId, (p) => ({ ...p, description: e.target.value }))}
              />
            </label>
          </div>
        )}

        <div className="editor-pack__actions">
          {readOnly ? (
            <button type="button" className="ui-btn ui-btn--primary" onClick={() => onDuplicate(pack)}>
              Duplicate to edit
            </button>
          ) : (
            <button type="button" className="ui-btn" onClick={() => onDuplicate(pack)}>
              Duplicate
            </button>
          )}
          <button type="button" className="ui-btn" onClick={() => onExport(pack)}>
            Export JSON
          </button>
          {onDelete && !confirmDelete && (
            <button type="button" className="ui-btn ui-btn--ghost editor-pack__delete" onClick={() => setConfirmDelete(true)}>
              Delete pack
            </button>
          )}
        </div>

        {onDelete && confirmDelete && (
          <div className="editor-confirm" role="alertdialog" aria-label="Delete pack">
            <span>
              Delete <strong>{pack.name || 'this pack'}</strong> and its {count} question{count === 1 ? '' : 's'}? This
              can’t be undone.
            </span>
            <button type="button" className="ui-btn ui-btn--danger ui-btn--sm" onClick={() => onDelete(packId)}>
              Delete pack
            </button>
            <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => setConfirmDelete(false)} autoFocus>
              Cancel
            </button>
          </div>
        )}

        <p className="editor-pack__stats">
          <span>
            <strong>{count}</strong> question{count === 1 ? '' : 's'}
          </span>
          <span className="editor-pack__dot" aria-hidden="true">
            ·
          </span>
          <span className="editor-pack__playable">
            <strong>{stats.playable}</strong> playable
          </span>
          {(problemCount > 0 || problemFilter) && (
            <>
              <span className="editor-pack__dot" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                className={`editor-pack__problems${problemFilter ? ' is-active' : ''}`}
                onClick={toggleProblems}
                aria-pressed={!!problemFilter}
                title={problemFilter ? 'Show all questions' : 'Show only questions that need fixing'}
              >
                <AlertIcon width={14} height={14} /> {problemCount} need{problemCount === 1 ? 's' : ''} fixing
                {problemFilter && <span className="editor-pack__problems-x"> · show all</span>}
              </button>
            </>
          )}
          {stats.warnings > 0 && (
            <>
              <span className="editor-pack__dot" aria-hidden="true">
                ·
              </span>
              <span className="editor-pack__warnings">
                {stats.warnings} with warnings
              </span>
            </>
          )}
        </p>
      </header>

      <div className="editor-toolbar">
        <h2 className="editor-toolbar__title">Questions</h2>
        {count > FILTER_FROM && (
          <input
            className="ui-input editor-toolbar__search"
            type="search"
            value={query}
            placeholder="Search questions and answers"
            aria-label="Search questions"
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        {visible.length > 0 && (
          <button type="button" className="ui-btn ui-btn--ghost ui-btn--sm editor-toolbar__expand" onClick={toggleAll}>
            {allExpanded ? 'Collapse all' : 'Expand all'}
          </button>
        )}
      </div>

      <div className="editor-questions">
        {visible.map(({ question, index }) => (
          <QuestionCard
            key={question.id}
            question={question}
            index={index}
            expanded={expanded.has(question.id)}
            onToggle={toggle}
            onChange={readOnly ? undefined : updateQuestion}
            onDelete={readOnly ? undefined : deleteQuestion}
            autoFocus={question.id === focusId}
          />
        ))}
        {visible.length === 0 && (
          <p className="editor-questions__empty ui-muted">
            {count === 0 ? 'No questions yet.' : 'No questions match.'}
          </p>
        )}
      </div>

      {!readOnly && (
        <button type="button" className="editor-add-question" onClick={addQuestion}>
          <PlusIcon /> Add question
        </button>
      )}
    </section>
  );
}
