// A lease belongs to a document, not to HTTP traffic or iframe visibility.
export class PreviewLeases {
  constructor({ now = Date.now, timeout = 60000, grace = 10000 } = {}) {
    this.now = now;
    this.timeout = timeout;
    this.grace = grace;
    this.projects = new Map();
  }

  update(project, clientId, sequence, release = false) {
    if (!clientId || !Number.isSafeInteger(sequence) || sequence < 0) return false;
    let clients = this.projects.get(project);
    if (!clients) { clients = new Map(); this.projects.set(project, clients); }
    const previous = clients.get(clientId);
    // A delayed heartbeat must not undo a more recent page-close notification.
    if (previous && sequence <= previous.sequence) return false;
    clients.set(clientId, { sequence, touchedAt: this.now(), release });
    return true;
  }

  deadline(project, startedAt) {
    const clients = this.projects.get(project);
    if (!clients?.size) return startedAt + this.timeout;
    return Math.max(...[...clients.values()].map(client =>
      client.touchedAt + (client.release ? this.grace : this.timeout)));
  }

  reclaimable(project, startedAt) {
    return this.now() >= this.deadline(project, startedAt);
  }

  prune(runningProjects) {
    for (const [project, clients] of this.projects) {
      if (runningProjects.has(project)) continue;
      if ([...clients.values()].every(client => this.now() - client.touchedAt > this.timeout * 2)) this.projects.delete(project);
    }
  }
}
