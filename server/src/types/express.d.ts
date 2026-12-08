import type { Player } from '../models/player.model.js';

declare global {
  namespace Express {
    interface Locals {
      /** Set by the HTTP auth middleware. */
      player?: Player;
    }
  }
}

export {};
