// Actions on work files: import (.rec, older .txt, or .zip), export (one file, or all as a
// zip), start over, and fork someone else's work. Each asks before replacing anything.

import { WORK_FILES, type ModuleId } from '../../workspace/paths';
import type { WorkSource } from '../../workspace/source';
import { download, exportZip, exportZipName, forkChanges, planImport, readUploads, resetChanges } from '../../workspace/transfer';
import type { WorkspaceStore } from '../../workspace/WorkspaceStore';
import { dialogs } from '../dialogs/dialogs';
import { describePath } from './accountFlows';

/** Opens the file picker; resolves the chosen files (empty if cancelled). */
export function pickFiles(accept = '.rec,.txt,.zip'): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = accept;
    input.addEventListener('change', () => resolve([...(input.files ?? [])]));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

/**
 * Imports work files. `only` restricts to one module's files (the module page's Import).
 * Returns whether anything was imported.
 */
export async function importFlow(store: WorkspaceStore, own: WorkSource, files?: File[], only?: ModuleId): Promise<boolean> {
  const chosen = files ?? (await pickFiles());
  if (chosen.length === 0) return false;
  let uploads;
  try {
    uploads = await readUploads(chosen);
  } catch (err) {
    await dialogs.message({ title: 'The file could not be read', text: err instanceof Error ? err.message : String(err), isError: true, expanded: true });
    return false;
  }
  const plan = planImport(uploads, own);
  if (only) {
    for (const item of plan.items.filter((i) => i.detected.info.module !== only)) {
      plan.rejected.push({ source: item.source, reason: `This is ${item.detected.info.title.toLowerCase()}; import it from Settings or that module.` });
    }
    plan.items = plan.items.filter((i) => i.detected.info.module === only);
  }
  if (plan.items.length === 0) {
    await dialogs.message({
      title: 'Nothing to import',
      text: plan.rejected.map((r) => `${r.source}: ${r.reason}`).join('\n') || 'No work files were chosen.',
      isError: true,
      expanded: true,
    });
    return false;
  }
  const replacing = plan.items.filter((i) => i.replaces);
  const ok = await dialogs.confirm({
    title: replacing.length > 0 ? 'Replace your work?' : 'Import work?',
    body: (
      <>
        <p>These files will be imported:</p>
        <ul className="plain-list">
          {plan.items.map((i) => (
            <li key={i.path}>
              <strong>{i.detected.info.title}</strong> from {i.source}
              {i.replaces ? ' — replaces your current work' : ''}
              {!i.digestOk && <div className="field-error">Its digest does not match its records (edited by hand?): the module will refuse it, as the desktop program does.</div>}
            </li>
          ))}
        </ul>
        {plan.rejected.length > 0 && (
          <>
            <p>Not imported:</p>
            <ul className="plain-list muted">
              {plan.rejected.map((r) => (
                <li key={r.source}>
                  {r.source}: {r.reason}
                </li>
              ))}
            </ul>
          </>
        )}
        {replacing.length > 0 && <p className="muted small">Replaced work is kept under Settings › Earlier copies.</p>}
      </>
    ),
    confirmLabel: replacing.length > 0 ? 'Replace and import' : 'Import',
    danger: replacing.length > 0,
  });
  if (!ok) return false;
  store.replaceFiles(Object.fromEntries(plan.items.map((i) => [i.path, i.text])), 'Replaced by an imported file');
  dialogs.notify(`Imported ${plan.items.map((i) => i.detected.info.title.toLowerCase()).join(', ')}.`, { tone: 'success' });
  return true;
}

/** Downloads one module's work file(s). */
export function exportModule(source: WorkSource, module: ModuleId): void {
  const files = WORK_FILES.filter((w) => w.module === module);
  let n = 0;
  for (const w of files) {
    const text = source.getFile(w.file);
    if (text != null) {
      download(w.file, text, 'text/plain;charset=utf-8');
      n++;
    }
  }
  if (n === 0) dialogs.notify('There is no work to export yet.', { tone: 'info' });
}

/** Downloads all the work as a zip. */
export function exportAll(source: WorkSource): void {
  if (source.paths().length === 0) {
    dialogs.notify('There is no work to export yet.', { tone: 'info' });
    return;
  }
  download(exportZipName(source.ownerName), exportZip(source), 'application/zip');
}

/** Starts over: deletes all the work (or one module's), after confirmation. */
export async function resetFlow(store: WorkspaceStore, own: WorkSource, module?: ModuleId): Promise<boolean> {
  const files = module ? WORK_FILES.filter((w) => w.module === module).map((w) => w.file) : undefined;
  const changes = resetChanges(own, files);
  const paths = Object.keys(changes);
  if (paths.length === 0) {
    dialogs.notify('There is no work to delete.', { tone: 'info' });
    return false;
  }
  const ok = await dialogs.confirm({
    title: module ? 'Start this module over?' : 'Start over?',
    body: (
      <>
        <p>This deletes your work in:</p>
        <ul className="plain-list">
          {paths.map((p) => (
            <li key={p}>{describePath(p)}</li>
          ))}
        </ul>
        <p className="muted small">A copy is kept under Settings › Earlier copies until newer copies push it out. Export your work first if you want to keep it.</p>
      </>
    ),
    confirmLabel: 'Delete my work',
    danger: true,
  });
  if (!ok) return false;
  store.replaceFiles(changes, 'Deleted when starting over');
  dialogs.notify('Your work was deleted. You are starting fresh.', { tone: 'info' });
  return true;
}

/** Copies someone's work into yours, after confirmation. */
export async function forkFlow(store: WorkspaceStore, own: WorkSource, from: WorkSource): Promise<boolean> {
  const changes = forkChanges(from);
  const paths = Object.keys(changes);
  if (paths.length === 0) {
    dialogs.notify(`${from.ownerName} has no work to fork.`, { tone: 'info' });
    return false;
  }
  const replaced = paths.filter((p) => own.getFile(p) != null);
  const ok = await dialogs.confirm({
    title: `Copy ${from.ownerName}'s work into yours?`,
    body: (
      <>
        <ul className="plain-list">
          {paths.map((p) => (
            <li key={p}>
              {describePath(p)}
              {own.getFile(p) != null ? ' — replaces your work' : ''}
            </li>
          ))}
        </ul>
        <p className="muted small">Modules they have no work in keep yours. {replaced.length > 0 ? 'Replaced work is kept under Settings › Earlier copies.' : ''}</p>
      </>
    ),
    confirmLabel: replaced.length > 0 ? 'Replace and fork' : 'Fork',
    danger: replaced.length > 0,
  });
  if (!ok) return false;
  store.replaceFiles(changes, `Replaced by forking ${from.ownerName}'s work`);
  dialogs.notify(`${from.ownerName}'s work is now in your workspace.`, { tone: 'success' });
  return true;
}

