import { memo, useEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { MAX_ANSWERS } from '../../game/config';
import type { Answer, Question } from '../../game/types';
import { MAX_POINTS, MIN_POINTS, questionIssues, sortAnswers } from '../../data/packStorage';
import { ConfirmButton } from './ConfirmButton';
import { AlertIcon, CheckIcon, ChevronIcon, CloseIcon, PlusIcon, SortIcon, TrashIcon } from './icons';

export type QuestionUpdater = (question: Question) => Question;

interface Props {
  question: Question;
  index: number;
  expanded: boolean;
  /** Omit for a read-only card (built-in packs). */
  onChange?: (id: string, update: QuestionUpdater) => void;
  onDelete?: (id: string) => void;
  onToggle: (id: string) => void;
  autoFocus?: boolean;
}

const MAX_PROMPT = 140;
const MAX_ANSWER_TEXT = 40;

function pointsFromInput(value: string): number {
  if (value.trim() === '') return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export const QuestionCard = memo(function QuestionCard(props: Props) {
  const { question, index, expanded, onChange, onDelete, onToggle, autoFocus } = props;
  const readOnly = !onChange;
  const issues = useMemo(() => questionIssues(question), [question]);
  const total = question.answers.reduce((sum, a) => sum + (Number.isFinite(a.points) ? a.points : 0), 0);
  const isSorted = question.answers.every((a, i) => i === 0 || question.answers[i - 1].points >= a.points);
  const status = issues.errors.length ? 'error' : issues.warnings.length ? 'warning' : 'ok';

  const cardRef = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<{ row: number; field: 'text' | 'points' } | null>(null);

  const focusField = (row: number, field: 'text' | 'points') =>
    cardRef.current?.querySelector<HTMLInputElement>(`[data-row="${row}"][data-field="${field}"]`)?.focus();

  // Focus a row added this render (it didn't exist when the click happened).
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    pendingFocus.current = null;
    focusField(target.row, target.field);
  });

  const update = (fn: QuestionUpdater) => onChange?.(question.id, fn);
  const setAnswer = (i: number, patch: Partial<Answer>) =>
    update((q) => ({ ...q, answers: q.answers.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  const addAnswer = () => {
    if (question.answers.length >= MAX_ANSWERS) return;
    pendingFocus.current = { row: question.answers.length, field: 'text' };
    update((q) => ({ ...q, answers: [...q.answers, { text: '', points: 0 }] }));
  };
  const removeAnswer = (i: number) => update((q) => ({ ...q, answers: q.answers.filter((_, j) => j !== i) }));

  // Enter walks text -> points -> next row, adding a row at the end.
  const onAnswerKey = (e: KeyboardEvent<HTMLInputElement>, row: number, field: 'text' | 'points') => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (field === 'text') focusField(row, 'points');
    else if (row < question.answers.length - 1) focusField(row + 1, 'text');
    else addAnswer();
  };

  const statusIcon =
    status === 'error' ? (
      <span className="editor-q__status editor-q__status--error" title={issues.errors.join('\n')}>
        <AlertIcon width={14} height={14} />
        {issues.errors.length} to fix
      </span>
    ) : status === 'warning' ? (
      <span className="editor-q__status editor-q__status--warning" title={issues.warnings.join('\n')}>
        <AlertIcon width={14} height={14} />
        Check
      </span>
    ) : (
      <span className="editor-q__status editor-q__status--ok" title="Ready to play">
        <CheckIcon width={14} height={14} />
      </span>
    );

  return (
    <div
      ref={cardRef}
      className={`editor-q editor-q--${status}${expanded ? ' is-expanded' : ''}`}
      data-question-id={question.id}
    >
      <div className="editor-q__head">
        <button
          type="button"
          className="editor-q__toggle"
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} question ${index + 1}`}
          onClick={() => onToggle(question.id)}
        >
          <ChevronIcon className="editor-q__chevron" />
          <span className="editor-q__num">{index + 1}</span>
        </button>

        {expanded && !readOnly ? (
          <input
            className={`ui-input editor-q__prompt-input${issues.promptInvalid ? ' ui-input--invalid' : ''}`}
            value={question.prompt}
            maxLength={MAX_PROMPT}
            placeholder="Name something…"
            aria-label={`Question ${index + 1}`}
            autoFocus={autoFocus}
            onChange={(e) => update((q) => ({ ...q, prompt: e.target.value }))}
          />
        ) : (
          <button type="button" className="editor-q__summary" onClick={() => onToggle(question.id)} tabIndex={-1}>
            <span className={`editor-q__prompt${question.prompt.trim() ? '' : ' is-empty'}`}>
              {question.prompt.trim() || 'Untitled question'}
            </span>
            <span className="editor-q__meta">
              {question.answers.length} answers · {total} pts
            </span>
          </button>
        )}

        {statusIcon}

        {expanded && onDelete && (
          <ConfirmButton
            className="editor-q__delete"
            title="Delete question"
            onConfirm={() => onDelete(question.id)}
            confirmLabel="Delete?"
          >
            <TrashIcon />
            <span className="editor-sr">Delete question</span>
          </ConfirmButton>
        )}
      </div>

      {expanded && (
        <div className="editor-q__body">
          <div className="editor-answers" role="table" aria-label={`Answers for question ${index + 1}`}>
            <div className="editor-answers__head" role="row">
              <span role="columnheader">#</span>
              <span role="columnheader">Answer</span>
              <span role="columnheader">Points</span>
              <span role="columnheader" className="editor-sr">
                Remove
              </span>
            </div>
            {question.answers.map((a, i) => {
              const bad = issues.answers[i];
              return (
                <div key={i} className="editor-answers__row" role="row">
                  <span className="editor-answers__num" role="cell">
                    {i + 1}
                  </span>
                  {readOnly ? (
                    <>
                      <span className="editor-answers__text" role="cell">
                        {a.text}
                      </span>
                      <span className="editor-answers__points" role="cell">
                        {a.points}
                      </span>
                      <span role="cell" />
                    </>
                  ) : (
                    <>
                      <span role="cell">
                        <input
                          className={`ui-input editor-answers__input${bad?.text ? ' ui-input--invalid' : ''}`}
                          value={a.text}
                          maxLength={MAX_ANSWER_TEXT}
                          placeholder={`Answer ${i + 1}`}
                          aria-label={`Answer ${i + 1} text`}
                          data-row={i}
                          data-field="text"
                          onChange={(e) => setAnswer(i, { text: e.target.value })}
                          onKeyDown={(e) => onAnswerKey(e, i, 'text')}
                        />
                      </span>
                      <span role="cell">
                        <input
                          className={`ui-input editor-answers__pts${bad?.points ? ' ui-input--invalid' : ''}`}
                          type="number"
                          inputMode="numeric"
                          min={MIN_POINTS}
                          max={MAX_POINTS}
                          step={1}
                          value={a.points === 0 ? '' : a.points}
                          placeholder="pts"
                          aria-label={`Answer ${i + 1} points`}
                          data-row={i}
                          data-field="points"
                          onChange={(e) => setAnswer(i, { points: pointsFromInput(e.target.value) })}
                          onKeyDown={(e) => onAnswerKey(e, i, 'points')}
                        />
                      </span>
                      <span role="cell">
                        <button
                          type="button"
                          className="ui-btn ui-btn--ghost ui-btn--sm editor-answers__remove"
                          aria-label={`Remove answer ${i + 1}`}
                          title="Remove answer"
                          onClick={() => removeAnswer(i)}
                        >
                          <CloseIcon width={14} height={14} />
                        </button>
                      </span>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <div className="editor-q__foot">
            {!readOnly && (
              <>
                <button
                  type="button"
                  className="ui-btn ui-btn--sm"
                  onClick={addAnswer}
                  disabled={question.answers.length >= MAX_ANSWERS}
                  title={question.answers.length >= MAX_ANSWERS ? `The board fits ${MAX_ANSWERS} answers` : undefined}
                >
                  <PlusIcon width={14} height={14} /> Add answer
                </button>
                <button
                  type="button"
                  className="ui-btn ui-btn--sm"
                  onClick={() => update((q) => ({ ...q, answers: sortAnswers(q.answers) }))}
                  disabled={isSorted}
                >
                  <SortIcon width={14} height={14} /> Sort by points
                </button>
              </>
            )}
            <span className={`editor-q__total${total > 100 ? ' is-over' : ''}`}>
              Total <strong>{total}</strong> / 100
            </span>
          </div>

          {(issues.errors.length > 0 || issues.warnings.length > 0) && (
            <ul className="editor-issues" aria-live="polite">
              {issues.errors.map((m) => (
                <li key={m} className="editor-issues__item editor-issues__item--error">
                  {m}
                </li>
              ))}
              {issues.warnings.map((m) => (
                <li key={m} className="editor-issues__item editor-issues__item--warning">
                  {m}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
});
