
## Engine core (data, program, problems): Java quirks reproduced

- `ProblemSet.createListView`: problems left out of the list (hidden, or excluded by the
  selector) still write their row into `rowToProblem` at row 0, so row 0 (often a blank
  heading) maps to the last left-out problem. `ProblemListModel` reproduces this (see
  tests/fixtures/core/list.json: row 0 maps to a hidden problem).
- `LogicProgram.expandEscapes`: a trailing single backslash makes the text before it appear
  twice (`"ab\"` gives `"abab\"`).
- `ScramblingWriter` loses everything it writes (its `scramblePendingLine` writes through its
  own overridden `write`, which appends to the line it then clears). Unused; not ported.
- `LogicProgram.resetOptions` clears the `altsymbols` flag but not the wedge symbols it set.
- `DataFiles.choose` picks the newer of a readable file and its legacy counterpart; a
  DataSource has no modification times, so the port uses the file asked for, else the other.

## Formula and rules engine: Java quirks reproduced

- Parser: every alternative of the JavaCC grammar has unbounded lookahead and `one_line`
  looks ahead over the whole line, so any syntax error is reported at the first token of the
  line ("Parse error at position 1." for `P&&Q`). Lexical errors are reported where the lexer
  fails, but only if the lookahead reaches that token (`P) #` is a parse error at 1).
- Lexer (JavaCC `ASCII_CharStream`): characters are cut to their low 8 bits, so e.g. U+0140
  lexes as `@` and U+0120 as a blank; `[` followed by a digit continues as a `{n}` placeholder,
  so `F[1}` parses (the variable `[1}`); a lexical error on the final newline is reported at
  column 0 ("Lexical error at position 0.").
- `new FormulaParseNode(String)` does not convert quantifier words, so its text ranges fail
  (NullPointerException) for text with `forall`/`exists`; `parseFormula` itself is fine.
- `FormulaParseNode.checkParenthesization` throws a NullPointerException when the text and the
  tree do not line up (e.g. a tab or a character cut to a blank inside a formula), so
  `parseFormula` throws a non-parse exception there.
- `SchemeInstantiation.assignFreshLetters` looks at `pendingLetters.elementAt(0)` on every
  pass (not `j`).
- `RuleProperties.addConverse` can add a converse twice (empty `if (!contains)` block).
- `BoundVariableMap.matches` uses binder indexes of the instantiated pattern to index the
  instance's binders (an index out of range throws, as in Java).

## Parsing and Recognition modules: Java quirks reproduced, and deviations

- Parsing messages: `parerr004` (wrong main connective) is not in messages/parsing.rec, so its
  message would be "bad error id"; the desktop never shows these messages (Check only sets the
  status to the summary), so this is invisible.
- `ParsingProblemPanel.resetWork` updates the tree's status label before clearing the root's
  selection, so in main-connective mode with autoCheck the label can show the old verdict.
- Loading a record fires the notation radio button's item event (as a click does): a saved
  "N" collapses the tree, and with autoCheck the result label is set on load.
- Loading a problem clears `lastUserProblem` (Parsing `clearProblem`, Recognition `reset`), and
  the User Problem dialogs set it just before loading, so they never start with the last one.
- "Delete the work on this problem" (the Java repository's `saveDeletedWork`) reloads the
  problem with `loadProblem`, which sets `problemIndex` to -1: the window is detached from the
  list, and the next Save asks for a new name.
- Deviations (Java throws, the port does not): a `*` main-connective value that is empty
  (`charAt(0)`) is read as not correct; an expansion string naming more children than a node
  has stops restoring there; a null statement (the empty new problem) counts as "" for the
  notation code (Java: NullPointerException when choosing a notation with autoCheck, or on Check).
- Clicks: the desktop tests a click's pixel x against the pixel positions of the operator
  ranges; the port takes the index of the character clicked (equivalent). The oracle replays
  mousePressed this way, without the flash.

## Symbolization (src/engine/modules/symbolization): Java behavior reproduced

- `matchTree` lets the *student's* unanalysed (NONE) node match anything (the test is on
  `this.connective`, the student tree), not the answer's as the notes say. Unfinished
  branches therefore never get error buttons; the check reports "Incomplete" first anyway.
- A binder never mismatches by its variable (only the connective is compared), so symerr002
  appears only on the binder buttons `showError` adds for a captured variable.
- Error buttons added by a hint (`showHint` when the node does not line up) are put on the
  panel without setting its `errorButton`, so a later Check's `clearErrors` does not remove
  them; they go when the node's connective changes or the problem is reloaded.
  `ConnectivePanel.buttons` keeps them, `errorButton` is the one `clearError` removes.
- Direct entry: after the "Badly Formed Expression" message the desktop goes on (the dialog
  is modal), finds the closest answer and, since the student's formula is then null,
  copies the answer's English into the unchanged tree (`copyTextFrom` also runs when either
  formula is null). The oracle's headless dialog throws there, so the fixtures compare only
  the tree after `buildFromText` for malformed input.
- "Delete the work on this problem" (`saveDeletedWork`) reloads the problem with
  `loadProblem`, which resets `problemIndex` to -1: the window forgets which problem of the
  list it shows (the next Save asks for a name).
- Answer Manager Delete/Replace joins the remaining answer keys with '.' without escaping
  them again, so a key containing '.' (e.g. "Symb 1.004-1" after `copyAnswersToUserKey`)
  is split into two keys on the next load.
- `addAnswer` / `addUserAnswer` compare `answerKeys != ""` by identity; the port compares by
  value (a Java substring of length 0 is the interned "" in current JDKs, so they agree).
- An atomic node whose code carries argument types ("*F{11}0") gets no child nodes, and the
  desktop then fails (NullPointerException) in isIncomplete, toString and the child
  snapshot. The data never has such codes and the Atomic Expression dialog escapes '{', so
  users cannot type one; the port treats the missing children as absent.
- Edit ▸ Statement / Scheme / Answers exist on the desktop only for an administrator
  install; the engine offers them (LPSymbolizer.editStatement/editScheme/openAnswerManager)
  with the desktop's permission checks (SymNot012, SymNot005).
- NodeMessage texts (and the Up action's replacement text) are kept with their \n, \l
  escapes; the desktop expands them (LogicProgram.expandEscapes) before showing them.
- The logPrint / logSubmit submission log (symdata.txt) is not kept.

## Truth Tables and Invalidity modules: Java quirks reproduced

- Truth problem states (the problem list, submissions: `getProblemState`) are computed by a
  scratch module whose options are those of an unnamed new problem (selectors match a null
  name only through their `u` flag), so a problem's own doAllRows/doAllWffs/doSetUp/doAllNodes
  settings affect only the Check button, not its listed state. `checkFull` trusts the `+`/`-`
  signs of the saved cell codes (only sentence-letter cells are re-derived from the row).
- A checked counterexample row that is out of range (hand-edited record) makes `checkFull`
  throw (ArrayIndexOutOfBoundsException; RangeError in the port).
- Each tree edit that leaves the edited node shown wrong adds 2 to the error count: the
  desktop's two linked views of the tree (valueTree and mirrorTree) each count it.
- The setup stage's OK-button stage (`TruthSetupButtons.stage`) persists across problems:
  loading a problem whose saved setup is past the letters keeps the previous problem's stage.
- `saveProblem` writes only `$ = @ # % * &` (and `e`, `t`): other `%` options, `!` and `u`
  fields of a problem are dropped when its work is saved.
- A user problem's text is offered again only when it was rejected (loading a problem clears
  `lastUserProblem`).
- Invalidity: quantifier expansion (Expand, the expanded Truth Table argument) names the
  elements `variableLetter(0)` + index: `a0, a1` in notation 1 but `i0, i1` in notation 2,
  where `i` is a variable letter.
- Invalidity: Expand at universe size 1 fails (NullPointerException) when the selection has
  no second part (e.g. `~P`), so nothing happens; the port returns without a change.
- Invalidity: the interpretation editor's cell labels for arity >= 2 start with a comma and
  do not separate the last element, e.g. `R(,01)` for R(0,1) (EditorCell.label keeps them).
- Invalidity: `getPrintProblems`' printIncorrect test lets every problem through; the Truth
  Table toolbar button sends the workspace selection, and `"null`="` when nothing is selected.
- Interpretations are equal by name and arity whatever their kind (`SymbolInterpretation.equals`).

Not reproduced (a bug of the desktop's recent "Delete Work sticks" change):
- `TruthDialogs/InvalidityDialogs.saveDeletedWork` reloads the problem with `loadProblem`,
  which sets `problemIndex` to -1, so the next save of that problem asks for a new name and
  adds a copy. The port keeps the problem's index.

## Derivation module: Java quirks reproduced, and deviations

- `DerivationProblemSet.removeProblem` means to drop a user rule UR... from the user rules but
  compares the whole name with "UR", so only a problem named exactly `UR` is dropped.
- `Justification.decode` has no branch for type 5 (`ASS BD`, encoded `5:L`/`5:R`): the choice
  is written but read back as null, so it is asked again.
- `InterchangeJustification.identityInstantiation` maps only the first letter (loops with
  `elementAt(0)`).
- `DerivationLine.moveIntoPreviousBox` / `moveOutOfBox` call `focus.requestFocus()` without a
  null check (a NullPointerException when no field has the focus); reproduced (TypeError).
- `DerivationMessage.format` does not substitute parameters in a module without a window
  (`doSubs`), so a hidden module's messages keep their `<param>`s (and `m` fields written from
  one would too). The web modules substitute (`doSubs` true); hidden replays use false.
- In a module without a window, rule queries after an incomplete instantiation (UI, EG, EI,
  LL..., EL, other schemes) fail without a message (`matchRule`: `frame == null`); restating
  relies on the cached justifications (`:` fields) instead.
- Validation messages of the rule queries (dernot0xx) open message windows even while
  checking in serial mode when the answers come from `RULE/answer`; so do they here.
- `LPDerivation.listRules` on an empty item (e.g. "MP..DN") throws
  StringIndexOutOfBoundsException; the port skips it (not in the course data).
- `DerivationProblemEntry.computeState` runs a whole check synchronously in Java; checking is
  asynchronous here, so an entry created with a state to compute starts `STATE_UNCHECKED` and
  `DerivationWorkspace.updateState` (awaited by the problem operations) computes it.
- `loadProblem`'s `boxAndCancel` for a `#` field may open a message window (dernot009/011 on
  malformed work); the port shows it without waiting (loading is synchronous).
- The oracle for this module (tools/oracle/derivation) shadows `BaseDialog` and `MessageDialog`
  with panels that hand every dialog to `OracleDialogs` (recorded, answered from a script), and
  gives the module a fake `ModuleFrame` (Unsafe.allocateInstance) so the rule queries run.
  It runs with bytecode verification off (`-XX:-BytecodeVerificationRemote`).

## Deliberate deviation: a bracketed result selects the IE / CIE rewrite

DerErr110's text says a formula in brackets after a rule name "is the result the step must
have", and for the other rules it selects among the rule's results. For IE and CIE the
desktop filters the rewrites only by the line's formula, on the last step of a check
(`findApplications`). In the middle of a queue it takes the first rewrite, or asks which one
when typing. So `PR1 IE/DN[P] DD` from `~~P` fails: DNI comes first. The port filters by the
bracketed formula too, on any step, typed or checked (`InterchangeJustification.findApplications`;
`tests/derivation/bracketInterchange.test.ts`). Without brackets nothing changes, and the
differential fixtures have no bracketed IE step.

## Deliberate deviation: no Practice Blue Book Exam problems

The web app leaves out the Practice Blue Book Exam problems (every course problem whose note
contains "This is a Practice Blue Book Exam problem": the N.7xx problems, 85 per notation:
derivation 48, symbolization 23, truth tables 9, invalidity 5) and their "Blue Book mode"
headings. The owner: they are not meant to be done on a computer and duplicate other
problems. `data/` is unchanged. The rule is `isExcludedProblem` in
`src/engine/problems/excludedProblems.ts`, applied in `LogicModule.readProblems` to course
and work files; the app turns it on (`src/ui/engine/engine.ts`), and it is off by default so
the differential tests run the desktop's behaviour. Blue Book records in an imported work
file are kept aside (`ProblemSet.excludedRecords`): the digest still verifies and saving
writes them back, so the file still loads in the desktop program with that work.
A work record is also left out when the course has a Blue Book problem of that name, since
opening a problem rewrites its record without the note (`noteCourseProblem`).

## Deliberate deviation: opened examples still count as examples

Opening a problem rewrites its work record from the derivation, as the desktop does, which drops
the course's fields: an example's `options: eg` goes with the rest. The desktop then counts an
opened example as a problem. The web app's counts (the problem list's count line and the
progress figures on the home and People pages and the server) take a record as an example when
it or the course's record of that name has the eg option (`ProblemSet.isExampleProblem`; in
`ProblemCounts`, `summarizeSet`). `tests/core/openedRecords.test.ts`.

## Deliberate deviation: notation 2 only

The site offers only notation 2, the notation of the current textbook; the desktop program
has both and takes the default from `links.conf` (`syntax: 1` in `data/`). The app loads the
engine with `syntax: 2` whatever `links.conf` says (`src/ui/engine/engine.ts`), keeps one work
file per module under its plain name (`derivation.rec`), and does not serve `data/syntax1/`
(`vite.config.ts`). The engine and its differential tests still cover both notations.
Work saved earlier under `syntax2/<file>` was renamed to `<file>`, and notation 1 work
(`syntax1/<file>`) was dropped: on the server by schema version 2 (`server/db.mjs`), in the
browser by `WorkspaceStore.migrateLegacyPaths`, which keeps notation 1 files as backups that
can be downloaded but not restored.

## Deliberate deviation: corrections to the course data

`data/` differs from the desktop program's data in two places, in both notations. The
differential fixtures were regenerated from the desktop program over the corrected data.
`scripts/sync-data.sh` copies the desktop's data over `data/`, so it undoes both: apply them
again after a sync.

- `theorems.list`: T78 and T79 were `(P->(Q->R))->((P->Q)<->(P->R))` and
  `(P->(Q->R))->(P&Q<->P&R)`, which are invalid and are not what Deriv 2.078 and 2.079 prove.
  They are now the proved formulas, `(P->(Q<->R))<->((P->Q)<->(P->R))` and
  `(P->(Q<->R))<->(P&Q<->P&R)`.
- `derivation-problems.rec`: the `proves:` fields of Deriv 5.050-5.065 had U and E swapped
  (5.050 derives the exists form, QElim1E, but said QElim1U), so solving one problem enabled the
  rule its neighbour is meant to prove. Each now names the rule it derives.

## Web-only feature: Expand (derivations)

The Expand button of the Derivations screen toggles a read-only view of the derivation
rewritten so that no line queues steps (the work itself is not changed): every line is a Show line, an assumption, or one rule applied to cited lines and
premises (premises stay references, PRn; theorems get lines of their own; DUP, DROP and SWAP
go). It also simplifies: citations go to the first line in reach with the formula, repeated
formulas and blank lines are dropped, and closed boxes (and a finished derivation) keep only
what their last line needs. The derivation is checked as Check does while its steps are
recorded, and the result is checked again before it is shown (it must be correct if the
original was); a derivation with an error in a line is not expanded. Pressing Expand again
returns to the derivation. `src/engine/modules/derivation/expandDerivation.ts`,
tested over every correct worked example and the student work in `tests/derivation/expand.test.ts`.

## Web-only feature: Tidy (derivations)

The Tidy button in the Derivations module bar cleans up many derivations at once. A dialog
asks which clean-ups (blank lines, unused lines, repeated lines, notation; all by default)
and which derivations with work (all by default; worked examples are left out), then shows
what would change for confirmation before the work is saved. Queued justifications stay as
they are (that is Expand's job); normalized notation keeps asserted results `[...]` (with their
formulas normalized), answers after `/` and comments. Unused and repeated lines are only
removed from derivations without line errors, and each tidied derivation is checked again: it
must keep its verdict, or it is left as it was. `src/engine/modules/derivation/tidyDerivation.ts`
(sharing Expand's step recording), `src/ui/modules/derivation/TidyDialog.tsx`; tested over the
worked examples and the student work in `tests/derivation/tidy.test.ts`. Modules can put
module-wide actions in the module bar through `ModuleProps.barSlot`.

## Web-only feature: derivation statistics

Completed derivations show their length in the problem list as the lines entered, followed
by the expanded count in much smaller type (e.g. 2 then a small 5: two lines as entered, five with
one rule per line; no slash, so it does not read as a fraction or progress). The Statistics button in the
Derivations module bar shows a table of every derivation with work: lines as entered (not
counting the problem line or blank lines), lines expanded (as Expand would show them; — with
line errors), depth (the most formulas on the stack of any justification) and Show lines
(not counting the problem line), sortable by any column, with averages. The figures come from
`measureDerivation` (`src/engine/modules/derivation/expandDerivation.ts`), worked out in the
background and cached per record (`src/ui/modules/derivation/derivationStats.ts`).

## Web-only feature: Incomplete only (problem lists)

Every module's problem list has an "Incomplete only" toggle under the search field. It hides the
problems in the correct state, every worked example (`options: eg`, including the examples given
with errors, such as Deriv 1.003Err) and the headings left with nothing under them, but keeps the
open problem, so finishing one does not make it vanish. It combines with the search, and the
setting is one for all modules, remembered in the browser (localStorage).
A row is a worked example when its record has the eg option or the course's record of that name
has it (`ProblemSet.isExampleProblem`), as Delete and the badge decide: a saved copy that lost the
option is still hidden. While it is on, Next and Previous step through the rows it shows (`nextProblem`), so they do not
open a hidden problem, which would then stay in the list as the open one.

## Web-only feature: copying a derivation to a problem with the same argument

Some problems have the same argument under two names (Deriv 3.023 and 3.038, 1.011 and 1.108 T8,
the practice exam pairs 1.7xx and 1.8xx, ...), and a student's work can hold a problem under
another name than the course's (chapter 5 is named differently in the two notations' files, e.g.
`Deriv 5.005 Ex38i` and `Deriv 5.005`). Every problem of the work counts, not only the course's.
Opening one that is not completed, when another
with the same conclusion and the same premises (identical formulas, in any order) is, offers to
copy that derivation (`copyDerivation.ts`, `DerivationScreen.tsx`). The copy keeps the open
problem's name, problem line and fields (its options and restrictions come from the course data
by name), takes the solved problem's lines, and renumbers the premise references: `PRn` in
justifications, cancel lines and Show commands, and the premise chosen for a plain `PR` (a cached
`2:i` justification). It is then checked and saved, so a copy that breaks one of the problem's own
restrictions shows its errors. Worked examples are never sources, and are never offered a copy.
"Not now" is remembered for the session.

## Web-only feature: notes on a derivation

Under the derivation, a Notes box holds free text that is saved with the problem's work and
shown, read-only, to anyone who views the work (`comment.ts`, `NotesBox.tsx`;
`LPDerivation.comment`). It is the work record's field `k`, written after the derivation's
lines, with line breaks as `\n` and backslashes doubled (a record is one line). The field has
no name in the record schema, so the readable work file writes it as `tag-k:`. That is what
keeps exported work loading in the desktop program: the desktop drops a field whose name it
does not know, and its records would then not match the file's digest, but it keeps a `tag-X`
field (its reader gives the same records as the port's, comment included). The desktop does
not show the comment, and drops it if the problem is saved there. Copying a solved problem's
derivation keeps the open problem's own comment. Expand shows the comment read-only; a worked
example's comment cannot be changed (the example cannot be).
