// Work-file paths: a workspace stores each module's work file under its name, e.g.
// 'derivation.rec' (the server's WORK_PATH_PATTERN). The file names are the desktop's readable
// work files (DataFiles.WORK_FILES). All work is in notation 2.

export type ModuleId = 'derivation' | 'truth-tables' | 'invalidity' | 'parsing' | 'symbolization' | 'recognition';

export interface WorkFileInfo {
  /** The readable file name, e.g. 'derivation.rec'. */
  file: string;
  /** The desktop's internal (older-format) name, e.g. 'derwork.txt'. */
  internal: string;
  /** The module the file belongs to. */
  module: ModuleId;
  title: string;
}

/** Every work file, in the order of DataFiles.WORK_FILES. */
export const WORK_FILES: readonly WorkFileInfo[] = [
  { file: 'derivation.rec', internal: 'derwork.txt', module: 'derivation', title: 'Derivation work' },
  { file: 'invalidity.rec', internal: 'invwork.txt', module: 'invalidity', title: 'Invalidity work' },
  { file: 'parsing.rec', internal: 'parwork.txt', module: 'parsing', title: 'Parsing work' },
  { file: 'recognition.rec', internal: 'recwork.txt', module: 'recognition', title: 'Rule-recognition work' },
  { file: 'symbolization.rec', internal: 'symwork.txt', module: 'symbolization', title: 'Symbolization work' },
  { file: 'truth-tables.rec', internal: 'truwork.txt', module: 'truth-tables', title: 'Truth-table work' },
  {
    file: 'symbolization-answers.rec',
    internal: 'keywork.txt',
    module: 'symbolization',
    title: 'Answer keys for your own symbolization problems',
  },
];

export function workFileInfo(file: string): WorkFileInfo | undefined {
  return WORK_FILES.find((w) => w.file === file);
}

/**
 * Paths of the time when the site kept work for two notations: 'syntax2/derivation.rec' is
 * now 'derivation.rec', and notation 1 work ('syntax1/...') is no longer used.
 */
export function legacyWorkPath(path: string): { notation: 1 | 2; file: string } | null {
  const m = /^syntax([12])\/([a-z-]+\.rec)$/.exec(path);
  return m ? { notation: m[1] === '1' ? 1 : 2, file: m[2] } : null;
}
