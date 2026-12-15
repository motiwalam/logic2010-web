// A formula in brackets after IE or CIE selects which rewrite the step makes, also in the
// middle of a queue (a deviation from the desktop program, which takes the first rewrite there).
import { expect, test } from 'vitest';
import { DerivationConfig } from '../../src/engine/modules/derivation/DerivationConfig';
import { DerivationWorkspace } from '../../src/engine/modules/derivation/DerivationWorkspace';
import { loadDerivation, RecordingDialogs, treeRecord, windowModule } from './support';

/** Checks a one-problem work file (the course data's rules, notation 2); returns the messages. */
async function check(work: string): Promise<{ ok: boolean; messages: string[] }> {
  await loadDerivation(2, false);
  const config = await DerivationConfig.load();
  const ws = await DerivationWorkspace.open(config, { fileName: 'derivation.rec', text: work });
  const i = ws.problems.indexOfName('Bracket IE');
  const m = windowModule(ws, new RecordingDialogs());
  m.loadProblem(ws.problems.getRecordAt(i)!);
  m.problemIndex = i;
  const ok = await m.checkProblem();
  return { ok, messages: treeRecord(m).map((l) => l.text).filter((t) => t !== '') };
}

const problem = (conclusion: string, queue: string) =>
  `problem: Bracket IE\nstatement: " ~~P .: ${conclusion}"\n  show: ${conclusion}\n  command: "\\"show conc\\""\n  cancel: "${queue}"\nend-box:\n`;

test('IE/DN mid-queue: the bracket picks DNI over DNE', async () => {
  // At ~~P both forms of DN apply: DNE gives P, DNI gives ~~~~P.
  const r = await check(problem('~~~~P', 'PR1 IE/DN[~~~~P] DD'));
  expect(r.messages).not.toContain('IE does not give the formula in brackets');
  expect(r.ok).toBe(true);
});

test('IE/DN mid-queue: the bracket picks DNE over DNI', async () => {
  const r = await check(problem('P', 'PR1 IE/DN[P] DD'));
  expect(r.ok).toBe(true);
});

test('IE mid-queue: a bracket no rewrite gives is still an error', async () => {
  const r = await check(problem('~~~~P', 'PR1 IE/DN[~~~~~~P] DD'));
  expect(r.ok).toBe(false);
});
