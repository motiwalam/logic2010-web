// The problem list counts a problem as a worked example when the course says it is one, even if
// the saved copy lost its eg option: "Incomplete only" hides it then, as Delete leaves its work.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { DerivationConfig } from '../../src/engine/modules/derivation/DerivationConfig';
import { DerivationWorkspace } from '../../src/engine/modules/derivation/DerivationWorkspace';
import { ProblemListModel } from '../../src/engine/problems/ProblemList';
import { onlyIncomplete, type ProblemRow } from '../../src/ui/components/ProblemList';
import { listFromModel } from '../../src/ui/modules/problemRows';
import { loadDerivation } from './support';

test('a saved worked example without its eg option is still an example in the list', async () => {
  await loadDerivation(1, false);
  let text = readFileSync(join(__dirname, '../fixtures/core/student-derivation.rec'), 'utf8');
  const i = text.indexOf('problem: Deriv 3.022EG1');
  const j = text.indexOf('\n\n', i);
  const block = text.slice(i, j);
  expect(block).toMatch(/^options: eg$/m);
  text = text.slice(0, i) + block.replace(/^options: eg\n/m, '') + text.slice(j);
  const ws = await DerivationWorkspace.open(await DerivationConfig.load(), { fileName: 'derivation.rec', text });
  const list = listFromModel(new ProblemListModel(ws.problems, ws.problems.exercises, {}), ws.problems);
  const row = list.rows.find((r): r is Extract<ProblemRow, { kind: 'problem' }> => r.kind === 'problem' && r.id === 'Deriv 3.022EG1');
  expect(row?.example).toBe(true);
  expect(onlyIncomplete(list.rows).some((r) => r.kind === 'problem' && r.id === 'Deriv 3.022EG1')).toBe(false);
}, 60000);
