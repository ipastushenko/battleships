/**
 * Serialises actions per game inside this process, so two fast clicks never race.
 * (Across processes, row locks and the version check in the repository take over.)
 */
export class GameLock {
  private readonly tails = new Map<string, Promise<unknown>>();

  async run<T>(gameUid: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(gameUid) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(task);
    this.tails.set(gameUid, current);
    try {
      return await current;
    } finally {
      if (this.tails.get(gameUid) === current) this.tails.delete(gameUid);
    }
  }
}
