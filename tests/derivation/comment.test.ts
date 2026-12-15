// Notes on a derivation (comment.ts): kept in the work record as a tag-k field, through the
// readable work file and its digest, and through loading and saving the derivation.
import { expect, test } from 'vitest';
import { decodeComment, encodeComment } from '../../src/engine/modules/derivation/comment';
import { DerivationConfig } from '../../src/engine/modules/derivation/DerivationConfig';
import { DerivationWorkspace } from '../../src/engine/modules/derivation/DerivationWorkspace';
import { openProblem, saveProblemRecord } from '../../src/engine/modules/derivation/problemOperations';
import { UserInfo } from '../../src/engine/program/UserInfo';
import { loadDerivation, RecordingDialogs, windowModule } from './support';

const TEXT = 'Two cases: L(pq) and L(qp) agree or not.\n\n  - see 5.013\nA backslash \\n stays, `backquotes` and "quotes" too.\r\nlast line ';

test('encodeComment and decodeComment', () => {
  const v = encodeComment(TEXT);
  expect(v).not.toContain('\n');
  expect(decodeComment(v)).toBe(TEXT.replace('\r\n', '\n'));
  expect(decodeComment(encodeComment('\\\\n'))).toBe('\\\\n');
});

test('a comment survives saving the work file and reading it back', async () => {
  await loadDerivation(2, false);
  const config = await DerivationConfig.load();
  const user = UserInfo.localUser();
  const ws = await DerivationWorkspace.open(config, null, user);
  const m = windowModule(ws, new RecordingDialogs());
  const i = ws.problems.indexOfName('Deriv 1.001');
  await openProblem(m, i);
  expect(m.comment).toBe('');
  expect(m.getChangedProblem()).toBeNull();

  m.comment = TEXT;
  const record = m.getChangedProblem();
  expect(record).not.toBeNull();
  await saveProblemRecord(m, record!);
  const written = ws.write(user).text;
  expect(written).toContain('tag-k:');

  const ws2 = await DerivationWorkspace.open(config, { fileName: 'derivation.rec', text: written }, user);
  expect(ws2.digestCheck?.ok ?? true).toBe(true);
  const m2 = windowModule(ws2, new RecordingDialogs());
  const j = ws2.problems.indexOfName('Deriv 1.001');
  await openProblem(m2, j);
  expect(m2.comment).toBe(TEXT.replace('\r\n', '\n'));
  expect(m2.getChangedProblem()).toBeNull();

  // clearing it removes the field
  m2.comment = '  ';
  await saveProblemRecord(m2, m2.getChangedProblem()!);
  expect(ws2.write(user).text).not.toContain('tag-k:');
});
