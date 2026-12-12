// Starting the logic engine in the browser: the program-wide configuration (links, messages,
// options, rules and theorems) loaded from <base>data/, always in notation 2 (the notation of
// the current textbook). Module screens remount (keyed by `generation`) after a load because
// the engine's tables are program-wide.

import { useSyncExternalStore } from 'react';
import { setExcludeBlueBookProblems } from '../../engine/problems/excludedProblems';
import { HttpDataSource } from '../../engine/data/DataSource';
import { getLink } from '../../engine/program/LogicProgram';
import { loadProgram } from '../../engine/program/loadProgram';

export const DATA_URL = (import.meta.env?.BASE_URL ?? '/').replace(/\/*$/, '/') + 'data/';

/** The notation of all work on this site. links.conf (`syntax:`) is not consulted. */
const NOTATION = 2;

export interface EngineState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  /** Increases with every successful load. */
  generation: number;
}

let state: EngineState = { status: 'idle', error: null, generation: 0 };
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;

function set(patch: Partial<EngineState>): void {
  state = { ...state, ...patch };
  for (const l of [...listeners]) l();
}

export function getEngineState(): EngineState {
  return state;
}

export function useEngine(): EngineState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getEngineState,
    getEngineState,
  );
}

/** Loads the program (once; again after a failure). */
export function loadEngine(): Promise<void> {
  if (state.status === 'ready') return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    set({ status: 'loading', error: null });
    try {
      // The web app leaves out the Practice Blue Book Exam problems (a deliberate deviation
      // from the desktop; src/engine/problems/excludedProblems.ts).
      setExcludeBlueBookProblems(true);
      await loadProgram(new HttpDataSource(DATA_URL), { syntax: NOTATION });
      set({ status: 'ready', generation: state.generation + 1 });
    } catch (err) {
      console.error(err);
      set({ status: 'error', error: err instanceof Error ? err.message : String(err) });
    } finally {
      loading = null;
    }
  })();
  return loading;
}

/** The URL of a data file, e.g. dataUrl('docs/derhelp.pdf'). */
export function dataUrl(path: string): string {
  return DATA_URL + path.split('/').map(encodeURIComponent).join('/');
}

/** A help document's URL from its links.conf key (e.g. 'derHelp'), or null. */
export function docUrl(key: string): string | null {
  const path = getLink(key);
  return path ? dataUrl(path) : null;
}
