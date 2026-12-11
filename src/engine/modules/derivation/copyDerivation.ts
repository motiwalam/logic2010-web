/**
 * Web-only: copying a completed derivation into a problem with the same argument (the same
 * premises, possibly in another order, and the same conclusion), such as Deriv 3.023 and
 * Deriv 3.038. The copy keeps the open problem's name, its problem line and its other fields;
 * the lines come from the solved problem, with the premise references (PRn in justifications
 * and Show commands, and the premise chosen for a plain PR) renumbered to the open problem's
 * order of premises. Not in the desktop program.
 */
import { TaggedRecord } from '../../data/TaggedRecord';
import type { Expression } from '../../formula/Expression';
import { ProblemSet } from '../../problems/ProblemSet';
import { STATE_CORRECT } from '../../problems/ProblemEntry';
import { ArgumentParser } from '../../rules/ArgumentParser';
import { isDigit } from './chars';
import { DerivationLineChecker } from './DerivationLineChecker';
import { getProblemStatement } from './DerivationProblemSet';
import type { DerivationWorkspace } from './DerivationWorkspace';

interface Argument {
  premises: Expression[];
  conclusion: Expression;
}

/** A completed problem with the same argument as another one. */
export interface SolvedTwin {
  /** Its index in the work and its name. */
  index: number;
  name: string;
  /** For each of its premises (0-based), the index of the same premise in the other problem. */
  premiseMap: number[];
  /** Whether the premises come in another order. */
  reordered: boolean;
}

const argumentCache = new WeakMap<DerivationWorkspace, Map<string, Argument | null>>();

/** The parsed argument of a statement (null if any part does not parse), cached per workspace. */
function argumentOf(ws: DerivationWorkspace, statement: string | null): Argument | null {
  if (statement == null) return null;
  let cache = argumentCache.get(ws);
  if (cache == null) argumentCache.set(ws, (cache = new Map()));
  if (cache.has(statement)) return cache.get(statement)!;
  const p = new ArgumentParser(statement, true);
  const arg = p.conclusion == null || p.premises.some((e) => e == null) ? null : { premises: p.premises as Expression[], conclusion: p.conclusion };
  cache.set(statement, arg);
  return arg;
}

/**
 * For each premise of source (0-based), the index of the identical premise of target, when the
 * two arguments have the same conclusion and the same premises (as a multiset); else null.
 * Repeated premises are paired in order.
 */
export function premiseMapping(target: Argument, source: Argument): number[] | null {
  if (!target.conclusion.isIdentical(source.conclusion)) return null;
  if (target.premises.length !== source.premises.length) return null;
  const used = new Set<number>();
  const map: number[] = [];
  for (const p of source.premises) {
    const k = target.premises.findIndex((q, j) => !used.has(j) && q.isIdentical(p));
    if (k === -1) return null;
    used.add(k);
    map.push(k);
  }
  return map;
}

/** Whether the problem at index is a worked example (its record or the course's says so). */
function isExampleAt(ws: DerivationWorkspace, index: number): boolean {
  const t = new TaggedRecord(ws.problems.getRecordAt(index) ?? '');
  return ProblemSet.isExample(t) || ws.isExample(t.getName());
}

/**
 * The completed problems of the work with the same argument as the problem at index, in list
 * order. Worked examples are not sources: their derivations are the course's, not the student's.
 */
export function findSolvedTwins(ws: DerivationWorkspace, index: number): SolvedTwin[] {
  const target = argumentOf(ws, getProblemStatement(ws.problems.getRecordAt(index)));
  if (target == null) return [];
  const out: SolvedTwin[] = [];
  for (let i = 0; i < ws.problems.size(); i++) {
    if (i === index || ws.problems.getEntryAt(i)?.state !== STATE_CORRECT || isExampleAt(ws, i)) continue;
    const record = ws.problems.getRecordAt(i);
    const source = argumentOf(ws, getProblemStatement(record));
    if (source == null) continue;
    const premiseMap = premiseMapping(target, source);
    if (premiseMap == null) continue;
    out.push({ index: i, name: new TaggedRecord(record).getName() ?? '', premiseMap, reordered: premiseMap.some((k, j) => k !== j) });
  }
  return out;
}

/**
 * Renumbers the premise references PRn (any letter case) in a justification or Show command:
 * premise n becomes premiseMap[n - 1] + 1. A reference is read as the checker reads one
 * (readPremiseNumber): a run of name characters and digits that starts with a name character;
 * text in brackets (an asserted formula) is left as it is.
 */
export function renumberPremises(text: string, premiseMap: readonly number[]): string {
  let out = '';
  let k = 0;
  let depth = 0;
  const isTokenChar = (c: string) => isDigit(c) || DerivationLineChecker.isNameChar(c);
  while (k < text.length) {
    const c = text.charAt(k);
    if (c === '[') depth++;
    else if (c === ']' && depth > 0) depth--;
    if (depth > 0 || !isTokenChar(c)) {
      out += c;
      k++;
      continue;
    }
    let j = k + 1;
    while (j < text.length && isTokenChar(text.charAt(j))) j++;
    const token = text.substring(k, j);
    const n = isDigit(c) ? -1 : DerivationLineChecker.parsePremiseNumber(token.toUpperCase());
    out += n >= 1 && n <= premiseMap.length ? token.substring(0, 2) + (premiseMap[n - 1] + 1) : token;
    k = j;
  }
  return out;
}

/** The fields [first, last] of the record's root box: the problem line to its end. */
function rootBoxRange(t: TaggedRecord): [number, number] | null {
  const n = t.getFieldCount();
  let first = -1;
  for (let k = 0; k < n; k++) {
    const c = t.tagAt(k);
    if (c === '-' || c === '+') {
      first = k;
      break;
    }
  }
  if (first === -1) return null;
  let depth = 0;
  let last = first;
  for (let k = first; k < n; k++) {
    const c = t.tagAt(k);
    if (c === '-' || c === '+') depth++;
    else if (c === '#' || c === '=') depth--;
    else if (!'<>:s'.includes(c)) continue;
    last = k;
    if (depth === 0) break;
  }
  return [first, last];
}

/**
 * The target record with its derivation replaced by the source record's, the premise
 * references renumbered with premiseMap (see SolvedTwin). The target keeps its name, problem
 * line and other fields (options, notes, error count, time); saved messages of either go (a
 * Check makes new ones). Null if either record has no problem line.
 */
export function copyDerivation(targetRecord: string, sourceRecord: string, premiseMap: readonly number[]): string | null {
  const target = new TaggedRecord(targetRecord);
  const source = new TaggedRecord(sourceRecord);
  const tr = rootBoxRange(target);
  const sr = rootBoxRange(source);
  if (tr == null || sr == null) return null;
  let s = '';
  const add = (t: TaggedRecord, k: number, value: string | null = t.valueAt(k)) => {
    if (t.tagAt(k) !== 'm') s += TaggedRecord.formatField(value, t.tagAt(k));
  };
  for (let k = 0; k <= tr[0]; k++) add(target, k);
  for (let k = sr[0] + 1; k <= sr[1]; k++) {
    const c = source.tagAt(k);
    const v = source.valueAt(k) ?? '';
    if (c === '>' || c === '#' || c === 's') {
      add(source, k, renumberPremises(v, premiseMap));
    } else if (c === ':' && v.startsWith('2:')) {
      // a PR step's chosen premise (0-based), PremiseJustification
      const i = Number.parseInt(v.substring(2), 10);
      add(source, k, Number.isInteger(i) && i >= 0 && i < premiseMap.length ? '2:' + premiseMap[i] : v);
    } else {
      add(source, k);
    }
  }
  for (let k = tr[1] + 1; k < target.getFieldCount(); k++) add(target, k);
  return TaggedRecord.toLine(s);
}
