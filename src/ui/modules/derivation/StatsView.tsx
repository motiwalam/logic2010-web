// The Statistics view of the Derivations screen: for each derivation with work, its length as
// entered and expanded (one rule per line), its depth (the most formulas on the stack of any
// justification) and its number of Show lines. Sortable by any column; a row opens its problem.
// Other people's published derivations can be added beside yours: each feature then has a
// column per person, and the smallest completed value of a row is marked.

import { useEffect, useState } from 'react';
import type { DerivationConfig } from '../../../engine/modules/derivation/DerivationConfig';
import type { DerivationStats } from '../../../engine/modules/derivation/expandDerivation';
import { api } from '../../../sync/api';
import { useWorkspace } from '../../app/context';
import { type ComparedPerson, type PersonCell, useComparedStats } from './derivationStats';

export interface StatsRow {
  index: number;
  name: string;
  /** "1.001: ~Q ∴ (P→Q)→~P" */
  label: string;
  example: boolean;
  /** Whether the work has a derivation of it (rows without one are course problems others may have done). */
  work: boolean;
  /** The problem's state in the work (STATE_CORRECT ...). */
  correct: boolean;
  stats: DerivationStats | null | undefined;
}

type Feature = 'lines' | 'expanded' | 'depth' | 'shows';
type Key = 'index' | Feature;

const FEATURES: { key: Feature; label: string; about: string }[] = [
  { key: 'lines', label: 'Lines', about: 'Lines as entered (not counting the problem line or blank lines)' },
  { key: 'expanded', label: 'Expanded', about: 'Lines with one rule per line (Expand); — if the derivation has errors' },
  { key: 'depth', label: 'Depth', about: 'The most formulas on the stack of any justification' },
  { key: 'shows', label: 'Shows', about: 'Show lines (not counting the problem line)' },
];

const PREFS_KEY = 'logic2010:derivation-stats';

interface Prefs {
  features: Feature[];
  /** Usernames to compare with, in lower case. */
  people: string[];
}

function loadPrefs(): Prefs {
  const all: Prefs = { features: FEATURES.map((f) => f.key), people: [] };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return all;
    const p = JSON.parse(raw) as Partial<Prefs>;
    const features = Array.isArray(p.features) ? FEATURES.map((f) => f.key).filter((k) => p.features!.includes(k)) : all.features;
    const people = Array.isArray(p.people) ? p.people.filter((x): x is string => typeof x === 'string') : [];
    return { features: features.length > 0 ? features : all.features, people };
  } catch {
    return all;
  }
}

/** A column of people: you (the work shown), then the people compared with. */
interface Who {
  key: string;
  label: string;
  cell: (r: StatsRow) => PersonCell | undefined;
}

function featureValue(s: DerivationStats, f: Feature): number | null {
  if (f === 'lines') return s.lines;
  if (f === 'expanded') return s.expandedLines;
  return f === 'depth' ? s.depth : s.shows;
}

/** A cell's number, or null if it has none (no work, still measuring, errors, or left out as not completed). */
function cellValue(c: PersonCell | undefined, f: Feature, completedOnly: boolean): number | null {
  if (c == null || c.stats == null || (completedOnly && !c.correct)) return null;
  return featureValue(c.stats, f);
}

function mean(values: number[]): string {
  return values.length === 0 ? '—' : (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1);
}

/** The indexes of the smallest values among completed derivations, if they are not all the same. */
function smallest(values: (number | null)[]): Set<number> {
  const known = values.filter((v): v is number => v != null);
  const out = new Set<number>();
  if (known.length < 2) return out;
  const min = Math.min(...known);
  if (known.every((v) => v === min)) return out;
  values.forEach((v, i) => v === min && out.add(i));
  return out;
}

export function StatsView({
  rows,
  pending,
  config,
  owner,
  onOpen,
  onClose,
}: {
  rows: StatsRow[];
  pending: number;
  config: DerivationConfig;
  /** The owner of the work shown, or null for your own. */
  owner: string | null;
  onOpen: (name: string) => void;
  onClose: () => void;
}) {
  const [sort, setSort] = useState<{ key: Key; who: number; down: boolean }>({ key: 'index', who: 0, down: false });
  const [completedOnly, setCompletedOnly] = useState(false);
  const [examples, setExamples] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const account = useWorkspace().account;
  const me = { label: owner ?? 'You', username: owner ?? (account.kind === 'user' ? account.username : null) };
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // not remembered
    }
  }, [prefs]);

  const compared = useComparedStats(config, prefs.people);
  const shownPeople = compared.people.filter((p) => p.error == null);
  const features = FEATURES.filter((f) => prefs.features.includes(f.key));
  const comparing = shownPeople.length > 0;

  // rebuilt on each render: the people's cells fill in as they are measured
  const whos: Who[] = [
    { key: '', label: me.label, cell: (r) => (r.work ? { stats: r.stats, correct: r.correct } : undefined) },
    ...shownPeople.map((p) => ({ key: p.key, label: p.name, cell: (r: StatsRow) => p.get(r.name) })),
  ];

  const shown = (() => {
    const list = rows.filter((r) => {
      if (!examples && r.example) return false;
      const cells = whos.map((w) => w.cell(r));
      return completedOnly ? cells.some((c) => c?.correct) : cells.some((c) => c != null);
    });
    const sign = sort.down ? -1 : 1;
    const who = whos[sort.who] ?? whos[0];
    const value = (r: StatsRow) => (sort.key === 'index' ? r.index : cellValue(who.cell(r), sort.key, completedOnly));
    return list.sort((a, b) => {
      const x = value(a);
      const y = value(b);
      // no value (no work, still measuring, or errors) sorts last either way
      if (x == null || y == null) return x == null && y == null ? a.index - b.index : x == null ? 1 : -1;
      return x !== y ? sign * (x - y) : a.index - b.index;
    });
  })();

  // the problems every column has completed: their averages compare like with like
  const together = comparing ? shown.filter((r) => whos.every((w) => w.cell(r)?.correct)) : [];

  const sortButton = (key: Key, who: number, label: string) => {
    const active = sort.key === key && (key === 'index' || sort.who === who);
    return (
      <button
        type="button"
        className="dl-stats-sort"
        // numbers first sort longest first; the problem order from the top
        onClick={() => setSort(active ? { key, who, down: !sort.down } : { key, who, down: key !== 'index' })}
      >
        {label}
        <span aria-hidden="true" className="dl-stats-arrow">
          {active ? (sort.down ? '▼' : '▲') : ''}
        </span>
      </button>
    );
  };
  const ariaSort = (key: Key, who: number) => (sort.key === key && (key === 'index' || sort.who === who) ? (sort.down ? 'descending' : 'ascending') : 'none');

  const averages = (list: StatsRow[], labelText: string, about: string) => (
    <tr>
      <th scope="row" title={about}>
        {labelText}
      </th>
      {features.map((f) => {
        const columns = whos.map((w) => list.map((r) => cellValue(w.cell(r), f.key, completedOnly)).filter((v): v is number => v != null));
        const means = columns.map(mean);
        const best = comparing ? smallest(means.map((m) => (m === '—' ? null : Number(m)))) : new Set<number>();
        return whos.map((w, i) => (
          <td key={f.key + '/' + w.key} className={'num' + (i === 0 && comparing ? ' group-start' : '') + (best.has(i) ? ' is-best' : '')} title={`${w.label}: average of ${columns[i].length}`}>
            {means[i]}
          </td>
        ));
      })}
    </tr>
  );

  return (
    <section className="dl-stats" aria-label="Derivation statistics">
      <div className="dl-stats-head">
        <h2>Statistics</h2>
        <label>
          <input type="checkbox" checked={completedOnly} onChange={() => setCompletedOnly(!completedOnly)} /> Completed only
        </label>
        <label>
          <input type="checkbox" checked={examples} onChange={() => setExamples(!examples)} /> Worked examples
        </label>
        {pending + compared.pending > 0 && <span className="muted small">Measuring… {pending + compared.pending} to go</span>}
        <button type="button" className="btn btn-small" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="dl-stats-options">
        <fieldset className="dl-stats-features">
          <legend>Columns</legend>
          {FEATURES.map((f) => {
            const on = prefs.features.includes(f.key);
            return (
              <label key={f.key} title={f.about}>
                <input
                  type="checkbox"
                  checked={on}
                  // at least one column stays
                  disabled={on && prefs.features.length === 1}
                  onChange={() => setPrefs({ ...prefs, features: on ? prefs.features.filter((k) => k !== f.key) : FEATURES.map((x) => x.key).filter((k) => k === f.key || prefs.features.includes(k)) })}
                />{' '}
                {f.label}
              </label>
            );
          })}
        </fieldset>
        <ComparePeople
          people={compared.people}
          me={me.username}
          onAdd={(key) => setPrefs({ ...prefs, people: [...prefs.people, key] })}
          onRemove={(key) => {
            const people = prefs.people.filter((k) => k !== key);
            if (sort.who > 0) setSort({ key: 'index', who: 0, down: false });
            setPrefs({ ...prefs, people });
          }}
        />
      </div>
      {comparing && <p className="muted small dl-stats-legend">Highlighted: the smallest value of a row among the completed derivations. Faded: not completed.</p>}
      {shown.length === 0 ? (
        <p className="muted">{rows.every((r) => !r.work) && !comparing ? 'No derivations with work yet.' : 'No derivations match.'}</p>
      ) : (
        <div className="dl-stats-scroll">
          <table className={'dl-stats-table' + (comparing ? ' is-comparing' : '')}>
            <thead>
              {comparing ? (
                <>
                  <tr>
                    <th scope="col" rowSpan={2} aria-sort={ariaSort('index', 0)} title="In the order of the problem list">
                      {sortButton('index', 0, 'Problem')}
                    </th>
                    {features.map((f) => (
                      <th key={f.key} scope="colgroup" colSpan={whos.length} className="dl-stats-group group-start" title={f.about}>
                        {f.label}
                      </th>
                    ))}
                  </tr>
                  <tr>
                    {features.map((f) =>
                      whos.map((w, i) => (
                        <th key={f.key + '/' + w.key} scope="col" className={'num' + (i === 0 ? ' group-start' : '')} aria-sort={ariaSort(f.key, i)} title={`${f.label}: ${w.label}`}>
                          {sortButton(f.key, i, w.label)}
                        </th>
                      )),
                    )}
                  </tr>
                </>
              ) : (
                <tr>
                  <th scope="col" aria-sort={ariaSort('index', 0)} title="In the order of the problem list">
                    {sortButton('index', 0, 'Problem')}
                  </th>
                  {features.map((f) => (
                    <th key={f.key} scope="col" className="num" aria-sort={ariaSort(f.key, 0)} title={f.about}>
                      {sortButton(f.key, 0, f.label)}
                    </th>
                  ))}
                </tr>
              )}
            </thead>
            <tbody>
              {shown.map((r) => {
                const cells = whos.map((w) => w.cell(r));
                return (
                  <tr key={r.index} className={r.correct ? 'is-correct' : undefined}>
                    <th scope="row">
                      <button type="button" className="linklike dl-stats-name" onClick={() => onOpen(r.name)}>
                        {r.correct && <span aria-label="completed">✓ </span>}
                        {r.label}
                      </button>
                    </th>
                    {features.map((f) => {
                      const best = comparing ? smallest(cells.map((c) => (c?.correct ? cellValue(c, f.key, false) : null))) : new Set<number>();
                      return cells.map((c, i) => {
                        const v = cellValue(c, f.key, completedOnly);
                        const hidden = c == null || (completedOnly && !c.correct);
                        const text = hidden ? '' : c.stats === undefined ? '…' : v == null ? '—' : v;
                        const cls = 'num' + (comparing && i === 0 ? ' group-start' : '') + (best.has(i) ? ' is-best' : '') + (comparing && !hidden && !c.correct ? ' is-incomplete' : '');
                        const title = comparing ? `${whos[i].label}: ${c == null ? 'no work' : !c.correct ? 'not completed' : 'completed'}` : undefined;
                        return (
                          <td key={f.key + '/' + whos[i].key} className={cls} title={title}>
                            {text}
                          </td>
                        );
                      });
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              {comparing
                ? averages(shown, 'Average', 'Each column over its own derivations')
                : averages(shown, `Average of ${shown.length}`, 'Over the derivations shown')}
              {comparing && averages(together, `${whos.length === 2 ? 'Both' : 'All'} completed (${together.length})`, `Over the ${together.length} problems everyone here has completed`)}
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

function ComparePeople({ people, me, onAdd, onRemove }: { people: ComparedPerson[]; me: string | null; onAdd: (key: string) => void; onRemove: (key: string) => void }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);

  useEffect(() => {
    const q = text.trim();
    if (q === '') {
      setSuggestions([]);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      api
        .listUsers({ query: q, limit: 10 })
        .then((r) => live && setSuggestions(r.users.map((u) => u.username)))
        .catch(() => live && setSuggestions([]));
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text]);

  const add = () => {
    const key = text.trim().toLowerCase();
    if (key === '') return;
    if (me != null && key === me.toLowerCase()) setProblem('That is the work shown here.');
    else if (people.some((p) => p.key === key)) setProblem(`${text.trim()} is already here.`);
    else {
      onAdd(key);
      setText('');
      setProblem(null);
    }
  };

  return (
    <div className="dl-stats-compare">
      <span className="dl-stats-compare-label" id="dl-compare-label">
        Compare with
      </span>
      {people.map((p) => (
        <span key={p.key} className={'dl-stats-person' + (p.error ? ' is-error' : '')} title={p.error ?? (p.loading ? 'Loading their work…' : `${p.count} derivations with work`)}>
          {p.name}
          {p.loading && <span className="muted"> …</span>}
          {!p.loading && !p.error && p.count === 0 && <span className="muted"> (no derivations)</span>}
          <button type="button" className="dl-stats-person-remove" aria-label={`Stop comparing with ${p.name}`} onClick={() => onRemove(p.key)}>
            ×
          </button>
        </span>
      ))}
      <form
        className="dl-stats-compare-add"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          type="search"
          className="input"
          list="dl-compare-users"
          placeholder="Username"
          aria-labelledby="dl-compare-label"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
        />
        <datalist id="dl-compare-users">
          {suggestions.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <button type="submit" className="btn btn-small" disabled={text.trim() === ''}>
          Add
        </button>
      </form>
      {problem && (
        <span className="field-error small" role="alert">
          {problem}
        </span>
      )}
      {people
        .filter((p) => p.error)
        .map((p) => (
          <span key={p.key} className="field-error small" role="alert">
            {p.name}: {p.error}
          </span>
        ))}
    </div>
  );
}
