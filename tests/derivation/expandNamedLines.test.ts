// Expand keeps and renumbers the lines an IE or CIE step names in its parameters ("IE/4"),
// which are not taken from the stack and so are not among the step's cited lines.
import { expect, test } from 'vitest';
import { DerivationConfig } from '../../src/engine/modules/derivation/DerivationConfig';
import { DerivationWorkspace } from '../../src/engine/modules/derivation/DerivationWorkspace';
import { checkingModule, expandDerivation } from '../../src/engine/modules/derivation/expandDerivation';
import { loadDerivation, treeRecord } from './support';

// Line 2 expands into two lines, so every later number moves; line 3 is used only as IE's
// equivalence.
const work = `problem: Expand IE
statement: " P<->Q. ~~P .: Q&~~Q"
  show: Q&~~Q
  command: "\\"show conc\\""
    line: Q
    reason: "PR2 DNE PR1 BP"
    line: P<->Q
    reason: "PR1"
    line: ~~Q
    reason: "PR2 IE/3"
    line: Q&~~Q
    reason: "2 4 Adj"
  cancel: "5 DD"
end-box:
`;

test('a line named only by IE/n is kept and renumbered', async () => {
  await loadDerivation(2, false);
  const ws = await DerivationWorkspace.open(await DerivationConfig.load(), { fileName: 'derivation.rec', text: work });
  const r = await expandDerivation(ws, ws.problems.getRecordAt(ws.problems.indexOfName('Expand IE'))!);
  expect(r.correct).toBe(true);
  const m = checkingModule(ws);
  m.loadProblem(r.record);
  expect(await m.checkProblem()).toBe(true);
  const lines = treeRecord(m).slice(2).map((l) => [l.f, l.a]);
  expect(lines).toEqual([
    ['P', 'PR2 DNE'],
    ['Q', '2 PR1 BP'],
    ['P<->Q', 'PR1'],
    ['~~Q', 'PR2 IE/4'],
    ['Q&~~Q', '3 5 Adj'],
    [null, '6 DD'],
  ]);
});
