/**
 * Who is online: open socket count per player. Several tabs count as one presence,
 * so closing one tab doesn't make the player look offline.
 */
export class PresenceService {
  private readonly sockets = new Map<string, number>();

  /** Returns true when this is the player's first open connection. */
  connected(playerUid: string): boolean {
    const count = (this.sockets.get(playerUid) ?? 0) + 1;
    this.sockets.set(playerUid, count);
    return count === 1;
  }

  /** Returns true when the player's last connection closed. */
  disconnected(playerUid: string): boolean {
    const count = (this.sockets.get(playerUid) ?? 0) - 1;
    if (count <= 0) {
      this.sockets.delete(playerUid);
      return true;
    }
    this.sockets.set(playerUid, count);
    return false;
  }

  isOnline(playerUid: string): boolean {
    return this.sockets.has(playerUid);
  }
}
