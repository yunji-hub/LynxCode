const saves = new Map<string, Promise<void>>();

/** Keep streaming snapshots in request order, even when an earlier save is slow. */
export function queueProjectSave(projectId: string, save: () => Promise<void>): Promise<void> {
  const previous = saves.get(projectId) || Promise.resolve();
  const next = previous.catch(() => {}).then(save);
  saves.set(projectId, next);
  const cleanup = () => { if (saves.get(projectId) === next) saves.delete(projectId); };
  void next.then(cleanup, cleanup);
  return next;
}

export async function flushProjectSaves(projectId: string): Promise<void> {
  let pending: Promise<void> | undefined;
  do {
    pending = saves.get(projectId);
    if (pending) await pending;
  } while (saves.get(projectId) && saves.get(projectId) !== pending);
}
