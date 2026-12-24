// OWNER: setup agent (PLAN.md §9).
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { PackEditor, type PackUpdater } from '../components/editor/PackEditor';
import { PackList } from '../components/editor/PackList';
import { AlertIcon, BackIcon, CheckIcon, CloseIcon, PlusIcon } from '../components/editor/icons';
import '../components/editor/editor.css';
import { HeroLogo } from '../components/setup/HeroLogo';
import {
  blankPack,
  duplicatePack,
  loadCustomPacks,
  packFileName,
  packToJson,
  parsePackJson,
  playableQuestionCount,
  saveCustomPacks,
} from '../data/packStorage';
import { BUILT_IN_PACKS } from '../data/packs';
import type { QuestionPack } from '../game/types';
import { useHashRoute } from '../hooks/useHashRoute';

const AUTOSAVE_MS = 300;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

type Notice = { kind: 'error' | 'success'; text: string };

function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Keeps the selected pack in the URL without adding history entries or firing hashchange. */
function rememberSelection(id: string | null) {
  try {
    history.replaceState(history.state, '', id ? `#/editor?pack=${encodeURIComponent(id)}` : '#/editor');
  } catch {
    // Cosmetic only.
  }
}

export function EditorScreen() {
  const { params } = useHashRoute();
  const [packs, setPacks] = useState<QuestionPack[]>(() => loadCustomPacks());
  const [savedPacks, setSavedPacks] = useState(packs);
  const [saveFailed, setSaveFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(() => params.get('pack'));
  const [freshId, setFreshId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const all = [...BUILT_IN_PACKS, ...packs];
  const selected = all.find((p) => p.id === selectedId) ?? packs[0] ?? BUILT_IN_PACKS[0] ?? null;

  // Debounced autosave; the effect re-arms on every edit.
  useEffect(() => {
    if (packs === savedPacks) return;
    const t = setTimeout(() => {
      setSaveFailed(!saveCustomPacks(packs));
      setSavedPacks(packs);
    }, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [packs, savedPacks]);

  // Flush a pending save when leaving the editor or closing the tab.
  const latest = useRef({ packs, dirty: false });
  useEffect(() => {
    latest.current = { packs, dirty: packs !== savedPacks };
  }, [packs, savedPacks]);
  useEffect(() => {
    const flush = () => {
      if (latest.current.dirty) saveCustomPacks(latest.current.packs);
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  useEffect(() => {
    if (notice?.kind !== 'success') return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    setFreshId(null);
    rememberSelection(id);
  }, []);

  const addPack = (pack: QuestionPack, fresh = false) => {
    setPacks((ps) => [...ps, pack]);
    select(pack.id);
    if (fresh) setFreshId(pack.id);
  };

  const updatePack = useCallback((id: string, fn: PackUpdater) => {
    setPacks((ps) => ps.map((p) => (p.id === id ? fn(p) : p)));
  }, []);

  const deletePack = useCallback(
    (id: string) => {
      const index = packs.findIndex((p) => p.id === id);
      const rest = packs.filter((p) => p.id !== id);
      setPacks(rest);
      const next = rest[Math.min(index, rest.length - 1)] ?? BUILT_IN_PACKS[0] ?? null;
      select(next?.id ?? null);
    },
    [packs, select],
  );

  const duplicate = useCallback(
    (pack: QuestionPack) => {
      const copy = duplicatePack(pack);
      setPacks((ps) => [...ps, copy]);
      select(copy.id);
      setNotice({ kind: 'success', text: `Made an editable copy of “${pack.name}”.` });
    },
    [select],
  );

  const exportPack = useCallback((pack: QuestionPack) => downloadText(packFileName(pack), packToJson(pack)), []);

  async function onImportFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setNotice({ kind: 'error', text: `${file.name} is too large to be a question pack.` });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setNotice({ kind: 'error', text: `Couldn’t read ${file.name}.` });
      return;
    }
    const result = parsePackJson(text);
    if (!result.ok) {
      setNotice({ kind: 'error', text: `Couldn’t import ${file.name}. ${result.error}` });
      return;
    }
    const { pack } = result;
    addPack(pack);
    const n = pack.questions.length;
    const playable = playableQuestionCount(pack);
    setNotice({
      kind: 'success',
      text:
        `Imported “${pack.name}” with ${n} question${n === 1 ? '' : 's'}` +
        (playable < n ? ` (${n - playable} need fixing).` : '.'),
    });
  }

  const status = saveFailed ? 'error' : packs === savedPacks ? 'saved' : 'saving';

  return (
    <div className="editor-screen">
      <header className="editor-topbar">
        <a className="ui-btn ui-btn--ghost editor-topbar__back" href="#/">
          <BackIcon /> Setup
        </a>
        <HeroLogo width={64} className="editor-topbar__logo" />
        <h1 className="editor-topbar__title">Question packs</h1>
        <span className={`editor-save editor-save--${status}`} role="status">
          {status === 'error' ? (
            <>
              <AlertIcon width={14} height={14} /> Couldn’t save. Storage is blocked or full.
            </>
          ) : status === 'saving' ? (
            'Saving…'
          ) : (
            <>
              <CheckIcon width={14} height={14} /> All changes saved
            </>
          )}
        </span>
      </header>

      <div className="editor-layout">
        <aside className="editor-sidebar">
          <div className="editor-sidebar__actions">
            <button type="button" className="ui-btn ui-btn--primary" onClick={() => addPack(blankPack(), true)}>
              <PlusIcon /> New pack
            </button>
            <button type="button" className="ui-btn" onClick={() => fileRef.current?.click()}>
              Import JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="editor-sr"
              tabIndex={-1}
              aria-label="Import a question pack JSON file"
              data-testid="import-input"
              onChange={onImportFile}
            />
          </div>
          <PackList builtIn={BUILT_IN_PACKS} custom={packs} selectedId={selected?.id ?? null} onSelect={select} />
        </aside>

        <main className="editor-main">
          {notice && (
            <div className={`editor-notice editor-notice--${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
              {notice.kind === 'error' ? <AlertIcon /> : <CheckIcon />}
              <span className="editor-notice__text">{notice.text}</span>
              <button
                type="button"
                className="ui-btn ui-btn--ghost ui-btn--sm"
                aria-label="Dismiss"
                onClick={() => setNotice(null)}
              >
                <CloseIcon width={14} height={14} />
              </button>
            </div>
          )}

          {selected ? (
            <PackEditor
              key={selected.id}
              pack={selected}
              onUpdate={selected.builtIn ? undefined : updatePack}
              onDelete={selected.builtIn ? undefined : deletePack}
              onDuplicate={duplicate}
              onExport={exportPack}
              fresh={selected.id === freshId}
            />
          ) : (
            <div className="editor-blank">
              <h2>No packs yet</h2>
              <p className="ui-muted">Create a pack or import one from a JSON file.</p>
              <button type="button" className="ui-btn ui-btn--primary" onClick={() => addPack(blankPack(), true)}>
                <PlusIcon /> New pack
              </button>
            </div>
          )}

          <details className="editor-format">
            <summary>JSON format</summary>
            <p className="ui-muted">
              Import and export use this shape. Ids are optional; each question needs 3–8 answers with whole-number
              points from 1 to 100.
            </p>
            <pre>{`{
  "name": "Office Party",
  "description": "Questions about work life",
  "questions": [
    {
      "prompt": "Name something people do in a meeting",
      "answers": [
        { "text": "Take notes", "points": 32 },
        { "text": "Check phone", "points": 27 },
        { "text": "Doze off", "points": 18 }
      ]
    }
  ]
}`}</pre>
          </details>
        </main>
      </div>
    </div>
  );
}
