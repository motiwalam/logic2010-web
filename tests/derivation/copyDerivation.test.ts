// Copying a completed derivation into a problem with the same argument (copyDerivation.ts).
import { expect, test } from 'vitest';
import { TaggedRecord } from '../../src/engine/data/TaggedRecord';
import { copyDerivation, findSolvedTwins, renumberPremises } from '../../src/engine/modules/derivation/copyDerivation';
import { getProblemStatement, removeWork } from '../../src/engine/modules/derivation/DerivationProblemSet';
import { STATE_CORRECT } from '../../src/engine/problems/ProblemEntry';
import { ArgumentParser } from '../../src/engine/rules/ArgumentParser';
import { loadDerivation, RecordingDialogs, windowModule } from './support';

test('renumberPremises', () => {
  const map = [2, 0, 1];
  expect(renumberPremises('pr1 PR2 mp pr3 sl', map)).toBe('pr3 PR1 mp pr2 sl');
  expect(renumberPremises('pr pr4 pr0 pr1/a 12 prove', map)).toBe('pr pr4 pr0 pr1/a 12 prove');
  expect(renumberPremises('show unneg pr2', map)).toBe('show unneg pr1');
  expect(renumberPremises('pr1 mp[PR2]', map)).toBe('pr3 mp[PR2]');
});

test('a solved twin is found and its derivation, copied, checks', async () => {
  const ws = await loadDerivation(1, true);
  const i = ws.problems.indexOfName('Deriv 1.108 T8');
  const entry = ws.problems.getEntryAt(i)!;
  entry.name = removeWork(new TaggedRecord(entry.name))!;
  entry.state = 0;
  const twins = findSolvedTwins(ws, i);
  expect(twins.map((t) => t.name)).toContain('Deriv 1.011');
  const t = twins.find((x) => x.name === 'Deriv 1.011')!;
  expect(t.reordered).toBe(false);
  const record = copyDerivation(ws.problems.getRecordAt(i)!, ws.problems.getRecordAt(t.index)!, t.premiseMap)!;
  expect(new TaggedRecord(record).getName()).toBe('Deriv 1.108 T8');
  const m = windowModule(ws, new RecordingDialogs());
  m.loadProblem(record);
  m.problemIndex = i;
  expect(await m.checkProblem()).toBe(true);
  // examples are not sources: 1.001 has worked examples but no completed work of its own here
  expect(findSolvedTwins(ws, ws.problems.indexOfName('Deriv 1.001')).every((x) => !/EG/.test(x.name))).toBe(true);
}, 60000);

test('every completed derivation of the student work checks when copied into its argument with the premises reversed', async () => {
  const ws = await loadDerivation(1, true);
  let tried = 0;
  const failed: string[] = [];
  for (let i = 0; i < ws.problems.size(); i++) {
    if (ws.problems.getEntryAt(i)!.state !== STATE_CORRECT) continue;
    const source = ws.problems.getRecordAt(i)!;
    const p = new ArgumentParser(getProblemStatement(source), true);
    if (p.premises.length < 2 || p.premises.some((e, k) => e == null || p.premises.some((f, j) => j !== k && f != null && e.isIdentical(f)))) continue;
    const name = new TaggedRecord(source).getName()!;
    const reversed = [...p.premiseTexts].reverse().join(' . ') + ' .: ' + p.conclusionText;
    const target = TaggedRecord.toLine(TaggedRecord.formatField(name, '$') + TaggedRecord.formatField(reversed, '-') + TaggedRecord.formatField('', '='));
    const n = p.premises.length;
    const map = p.premises.map((_, k) => n - 1 - k);
    const m = windowModule(ws, new RecordingDialogs());
    m.loadProblem(copyDerivation(target, source, map)!);
    m.problemIndex = i;
    tried++;
    if (!(await m.checkProblem())) failed.push(name);
  }
  console.log('reversed-premise copies checked:', tried);
  expect(tried).toBeGreaterThan(20);
  expect(failed).toEqual([]);
}, 120000);
