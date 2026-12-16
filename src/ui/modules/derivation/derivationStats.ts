// The statistics of the derivations of a work (measureDerivation), worked out in the
// background and kept per record text, for the problem list's line counts and the Statistics
// view; and those of other people's published work, for the view's comparison.

import { useEffect, useState } from 'react';
import { TaggedRecord } from '../../../engine/data/TaggedRecord';
import type { DerivationConfig } from '../../../engine/modules/derivation/DerivationConfig';
import { hasWork } from '../../../engine/modules/derivation/DerivationProblemSet';
import { DerivationWorkspace } from '../../../engine/modules/derivation/DerivationWorkspace';
import { type DerivationStats, measureDerivation } from '../../../engine/modules/derivation/expandDerivation';
import { STATE_CORRECT } from '../../../engine/problems/ProblemEntry';
import { derModule } from '../../../engine/program/ModuleConstants';
import { api } from '../../../sync/api';
import { apiErrorText } from '../../app/accountFlows';
import { workUser } from '../parsing/shared';

const caches = new WeakMap<DerivationWorkspace, Map<string, DerivationStats | null>>();

function cacheOf(ws: DerivationWorkspace): Map<string, DerivationStats | null> {
  let cache = caches.get(ws);
  if (cache == null) caches.set(ws, (cache = new Map()));
  return cache;
}

export interface StatsStore {
  /** The statistics of a record: undefined while not worked out yet, null if it has no problem. */
  get(record: string | null): DerivationStats | null | undefined;
  /** Records with work still to measure, and all of them. */
  pending: number;
  total: number;
}

/** Measures every derivation with work, a few at a time; re-renders as results come in. `revision` changes when the work does. */
export function useDerivationStats(ws: DerivationWorkspace, revision: number): StatsStore {
  const [, setTick] = useState(0);
  const [progress, setProgress] = useState({ pending: 0, total: 0 });
  useEffect(() => {
    const cache = cacheOf(ws);
    const records: string[] = [];
    for (let i = 0; i < ws.problems.size(); i++) {
      const record = ws.problems.getRecordAt(i);
      if (record != null && hasWork(new TaggedRecord(record))) records.push(record);
    }
    const todo = records.filter((r) => !cache.has(r));
    setProgress({ pending: todo.length, total: records.length });
    if (todo.length === 0) return;
    let live = true;
    void (async () => {
      let since = performance.now();
      for (let k = 0; k < todo.length && live; k++) {
        try {
          cache.set(todo[k], await measureDerivation(ws, todo[k]));
        } catch {
          cache.set(todo[k], null);
        }
        // yield to the page now and then, and show what is there
        if (performance.now() - since > 40 || k === todo.length - 1) {
          setProgress({ pending: todo.length - k - 1, total: records.length });
          setTick((n) => n + 1);
          await new Promise((r) => setTimeout(r, 0));
          since = performance.now();
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [ws, revision]);
  const cache = cacheOf(ws);
  return { get: (record) => (record == null ? undefined : cache.get(record)), pending: progress.pending, total: progress.total };
}

// ---- other people's derivations, for the Statistics view's comparison ----

interface PersonProblem {
  record: string;
  correct: boolean;
}

interface LoadedPerson {
  /** The username as the server spells it. */
  name: string;
  ws: DerivationWorkspace | null;
  /** Their course problems with work, by name. */
  problems: Map<string, PersonProblem>;
}

const STALE_MS = 2 * 60 * 1000;
const fetched = new Map<string, { at: number; work: Promise<LoadedPerson> }>();
// by username key and record text, so a fresh fetch measures only what changed
const personStats = new Map<string, DerivationStats | null>();

async function loadPerson(config: DerivationConfig, key: string): Promise<LoadedPerson> {
  const w = await api.getUserWork(key);
  const text = w.files.find((f) => f.path === 'derivation.rec')?.content ?? null;
  const problems = new Map<string, PersonProblem>();
  if (text == null) return { name: w.user.username, ws: null, problems };
  const ws = await DerivationWorkspace.open(config, { fileName: 'derivation.rec', text }, workUser(derModule));
  if (ws.digestCheck != null && !ws.digestCheck.ok) throw new Error('Their work file does not match its digest.');
  for (let i = 0; i < ws.problems.size(); i++) {
    const record = ws.problems.getRecordAt(i);
    if (record == null) continue;
    const t = new TaggedRecord(record);
    const name = t.getName();
    // user problems of the same name are different arguments
    if (name == null || !hasWork(t) || !ws.isExercise(name)) continue;
    problems.set(name, { record, correct: ws.problems.getEntryAt(i)?.state === STATE_CORRECT });
  }
  return { name: w.user.username, ws, problems };
}

function fetchPerson(config: DerivationConfig, key: string): Promise<LoadedPerson> {
  const cached = fetched.get(key);
  if (cached != null && Date.now() - cached.at < STALE_MS) return cached.work;
  const work = loadPerson(config, key);
  fetched.set(key, { at: Date.now(), work });
  // a failed fetch is tried again next time
  work.catch(() => fetched.get(key)?.work === work && fetched.delete(key));
  return work;
}

export interface PersonCell {
  /** undefined while not measured yet, null if it could not be measured. */
  stats: DerivationStats | null | undefined;
  correct: boolean;
}

export interface ComparedPerson {
  /** The username as typed, in lower case. */
  key: string;
  /** The username as the server spells it, once loaded. */
  name: string;
  loading: boolean;
  error: string | null;
  /** How many course problems they have work on. */
  count: number;
  /** Their derivation of a course problem; undefined if they have no work on it. */
  get(name: string): PersonCell | undefined;
}

/** Loads and measures the derivations of the people named by `keys` (lower-case usernames). */
export function useComparedStats(config: DerivationConfig, keys: readonly string[]): { people: ComparedPerson[]; pending: number } {
  const [loaded, setLoaded] = useState<ReadonlyMap<string, LoadedPerson | { error: string }>>(new Map());
  const [, setTick] = useState(0);
  const [pending, setPending] = useState(0);
  const keyList = keys.join('\n');

  useEffect(() => {
    let live = true;
    for (const key of keys) {
      fetchPerson(config, key).then(
        (p) => live && setLoaded((m) => new Map(m).set(key, p)),
        (e: unknown) => live && setLoaded((m) => new Map(m).set(key, { error: apiErrorText(e) })),
      );
    }
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, keyList]);

  useEffect(() => {
    const todo: { id: string; ws: DerivationWorkspace; record: string }[] = [];
    for (const key of keys) {
      const p = loaded.get(key);
      if (p == null || 'error' in p || p.ws == null) continue;
      for (const { record } of p.problems.values()) {
        const id = key + '\n' + record;
        if (!personStats.has(id)) todo.push({ id, ws: p.ws, record });
      }
    }
    setPending(todo.length);
    if (todo.length === 0) return;
    let live = true;
    void (async () => {
      let since = performance.now();
      for (let k = 0; k < todo.length && live; k++) {
        try {
          personStats.set(todo[k].id, await measureDerivation(todo[k].ws, todo[k].record));
        } catch {
          personStats.set(todo[k].id, null);
        }
        if (performance.now() - since > 40 || k === todo.length - 1) {
          setPending(todo.length - k - 1);
          setTick((n) => n + 1);
          await new Promise((r) => setTimeout(r, 0));
          since = performance.now();
        }
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, keyList]);

  const people = keys.map((key): ComparedPerson => {
    const p = loaded.get(key);
    if (p == null) return { key, name: key, loading: true, error: null, count: 0, get: () => undefined };
    if ('error' in p) return { key, name: key, loading: false, error: p.error, count: 0, get: () => undefined };
    return {
      key,
      name: p.name,
      loading: false,
      error: null,
      count: p.problems.size,
      get: (name) => {
        const problem = p.problems.get(name);
        return problem == null ? undefined : { stats: personStats.get(key + '\n' + problem.record), correct: problem.correct };
      },
    };
  });
  return { people, pending };
}
