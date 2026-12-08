import { otherSeat } from '../game/game-engine.js';
import { ratingsAfterWin } from '../game/rating/elo.js';
import type { FinishReason, Game, Seat } from '../models/game.model.js';
import type { GameRatings, SeatRating } from '../models/rating.model.js';
import type { Executor } from '../repositories/executor.js';
import type { SeatPlayer } from '../repositories/game-player.repository.js';
import type { RatingRepository } from '../repositories/rating.repository.js';

/** Endings that decide a rated game. Cancelled or abandoned games change nothing. */
const RATED_REASONS: ReadonlySet<FinishReason> = new Set(['all_sunk', 'resigned', 'timeout']);

/** Elo for rated games; plugged into the game store's finish and snapshot hooks. */
export class RatingService {
  constructor(private readonly ratings: RatingRepository) {}

  /**
   * Applies the result of a just-finished rated game, inside the transaction that finishes it.
   * Safe to call twice: the history's primary key stops a second application.
   */
  async applyResult(tx: Executor, game: Game, seats: readonly SeatPlayer[]): Promise<void> {
    if (!game.rated || game.winnerSeat === null) return;
    if (game.finishReason === null || !RATED_REASONS.has(game.finishReason)) return;
    const winner = seats.find((s) => s.seat === game.winnerSeat);
    const loser = seats.find((s) => s.seat === otherSeat(game.winnerSeat ?? 1));
    if (!winner || !loser) return;

    const rows = await this.ratings.findMany([winner.player.uid, loser.player.uid], tx, {
      forUpdate: true,
    });
    const winnerRow = rows.find((r) => r.playerUid === winner.player.uid);
    const loserRow = rows.find((r) => r.playerUid === loser.player.uid);
    if (!winnerRow || !loserRow) return; // only accounts have ratings; ranked pairs accounts only

    const after = ratingsAfterWin(winnerRow, loserRow);
    await this.ratings.applyChange(tx, {
      gameUid: game.uid,
      playerUid: winner.player.uid,
      before: winnerRow.rating,
      after: after.winner,
      won: true,
    });
    await this.ratings.applyChange(tx, {
      gameUid: game.uid,
      playerUid: loser.player.uid,
      before: loserRow.rating,
      after: after.loser,
      won: false,
    });
  }

  /** Both seats' ratings for showing a rated game; null for unrated games. */
  async ratingsFor(
    db: Executor,
    game: Game,
    seats: readonly SeatPlayer[],
  ): Promise<GameRatings | null> {
    if (!game.rated) return null;
    const uids = seats.map((s) => s.player.uid);
    const [rows, changes] = await Promise.all([
      this.ratings.findMany(uids, db),
      this.ratings.findChanges(db, game.uid),
    ]);
    const seatRating = (seat: Seat): SeatRating => {
      const uid = seats.find((s) => s.seat === seat)?.player.uid;
      const change = changes.find((c) => c.playerUid === uid);
      const current = rows.find((r) => r.playerUid === uid)?.rating ?? 0;
      return {
        // a finished game shows the rating it ended with, not later results
        rating: change ? change.after : current,
        change: change ? { before: change.before, after: change.after } : null,
      };
    };
    return { 1: seatRating(1), 2: seatRating(2) };
  }
}
