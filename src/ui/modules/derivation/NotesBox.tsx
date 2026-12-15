// Notes under a derivation (web only): free text saved with the problem's work, and shown
// to anyone who views the work. The engine keeps it as LPDerivation.comment.
import { useLayoutEffect, useReducer, useRef } from 'react';
import type { LPDerivation } from '../../../engine/modules/derivation/LPDerivation';

export function NotesBox({ m, readOnly, onCommit }: { m: LPDerivation; readOnly: boolean; onCommit: () => void }) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const field = useRef<HTMLTextAreaElement>(null);
  const text = m.comment;

  // grow with the text (no inner scroll bar)
  useLayoutEffect(() => {
    const el = field.current;
    if (el == null) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  }, [text, readOnly]);

  if (readOnly) {
    if (text.trim() === '') return null;
    return (
      <section className="dl-notes" aria-labelledby="dl-notes-title">
        <h2 id="dl-notes-title" className="dl-notes-title">
          Notes
        </h2>
        <div className="dl-notes-text">{text}</div>
      </section>
    );
  }
  return (
    <section className="dl-notes" aria-labelledby="dl-notes-title">
      <label id="dl-notes-title" htmlFor="dl-notes-field" className="dl-notes-title">
        Notes
      </label>
      <textarea
        id="dl-notes-field"
        ref={field}
        className="input dl-notes-field"
        rows={3}
        value={text}
        placeholder="Context, the idea behind the derivation, what makes it tricky… Saved with your work; anyone who views your work can read it."
        onChange={(e) => {
          m.comment = e.target.value;
          rerender();
        }}
        onBlur={onCommit}
      />
      {text.trim() !== '' && <div className="dl-notes-text dl-print-only">{text}</div>}
    </section>
  );
}
