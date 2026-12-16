// Opening a problem rewrites its work record from the derivation (as the desktop does), which
// drops the course's fields: an example's eg option, a Blue Book problem's note. Such work still
// counts the way the course record says.
import { TaggedRecord } from '../../src/engine/data/TaggedRecord';
import { setExcludeBlueBookProblems } from '../../src/engine/problems/excludedProblems';
import { readExercises, readWork, writeProblems } from '../../src/engine/problems/LogicModule';
import { ProblemCounts, ProblemListModel } from '../../src/engine/problems/ProblemList';
import { ProblemSet } from '../../src/engine/problems/ProblemSet';
import { loadProgram } from '../../src/engine/program/loadProgram';
import { UserInfo } from '../../src/engine/program/UserInfo';
import derivationModule from '../../src/ui/modules/derivation/index';
import { TestProblemSet } from '../support/coreModules';
import { repoData } from '../support/fsDataSource';

const EXAMPLE = 'Deriv 1.001EG1';
const BLUE_BOOK = 'Deriv 1.701';

/** The course's derivation problems as work, with the eg option and the notes dropped from some. */
async function work(stripped: string[]): Promise<TestProblemSet> {
  const set = new TestProblemSet(0);
  await readWork(set, 'derwork.txt', null);
  for (const name of stripped) {
    const i = set.indexOfName(name);
    set.replaceProblem(TaggedRecord.removeTags(set.getRecordAt(i)!, '%!'), i);
  }
  return set;
}

beforeAll(() => loadProgram(repoData, { syntax: 2 }));
afterEach(() => setExcludeBlueBookProblems(false));

test('the stripped records really lost the eg option and the note', async () => {
  const set = await work([EXAMPLE, BLUE_BOOK]);
  expect(TaggedRecord.isExample(set.getRecord(EXAMPLE))).toBe(false);
  expect(set.getRecord(BLUE_BOOK)).not.toContain('Blue Book');
});

test('an example that lost its eg option is still an example', async () => {
  const exercises = new TestProblemSet(0);
  await readExercises(exercises, 'derwork.txt');
  const set = await work([EXAMPLE]);
  set.exercises = exercises;
  const record = new TaggedRecord(set.getRecord(EXAMPLE));
  expect(ProblemSet.isExampleProblem(record, exercises)).toBe(true);
  expect(ProblemSet.isExampleProblem(record, null)).toBe(false);

  const counted = async (s: TestProblemSet) => {
    const model = new ProblemListModel(s, exercises, {});
    return new ProblemCounts(s, exercises, model).count(model.allRowToProblem)[1];
  };
  expect(await counted(set)).toBe(await counted(await work([])));
});

test('a Blue Book problem that lost its note is still left out', async () => {
  const user = UserInfo.localUser();
  const saved = writeProblems(await work([BLUE_BOOK]), 'derwork.txt', user).text;
  setExcludeBlueBookProblems(true);
  await readExercises(new TestProblemSet(0), 'derwork.txt');
  const back = new TestProblemSet(0);
  await readWork(back, 'derwork.txt', { fileName: 'derivation.rec', text: saved });
  expect(back.getEntry(BLUE_BOOK)).toBeNull();
  expect(back.excludedRecords.some((r) => TaggedRecord.nameOf(r.record) === BLUE_BOOK)).toBe(true);
  expect(writeProblems(back, 'derwork.txt', user).text).toBe(saved);
});

test('summarize totals are those of the course', async () => {
  const text = async (stripped: string[]) => writeProblems(await work(stripped), 'derwork.txt', UserInfo.localUser()).text;
  const plainText = await text([]);
  const openedText = await text([EXAMPLE, BLUE_BOOK]);
  setExcludeBlueBookProblems(true);
  const plain = await derivationModule.summarize!(plainText);
  const opened = await derivationModule.summarize!(openedText);
  expect(opened.total).toBe(plain.total);
});
