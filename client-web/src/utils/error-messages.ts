import { isApiError } from '@/errors/api-error';
import type { ErrorCode } from '@/models/error.model';

const MESSAGES: Partial<Record<ErrorCode, string>> = {
  NETWORK: 'Cannot reach the server. Check your connection and try again.',
  SERVER_NOT_READY: 'The server is starting, try again in a moment.',
  GAME_NOT_FOUND: 'This game does not exist or has ended.',
  GAME_FULL: 'This game already has two players.',
  NOT_YOUR_TURN: "It's your opponent's turn.",
  CELL_ALREADY_SHOT: 'You already know what is in that cell.',
  INVALID_FLEET: 'The fleet is not valid. Check that every ship is placed and none touch.',
  OPPONENT_OFFLINE: 'Your opponent is offline. Wait for them to reconnect.',
  UNAUTHORIZED: 'Your session has ended. Please sign in again.',
  SESSION_EXPIRED: 'Your session has ended. Please sign in again.',
  ACCOUNT_REQUIRED: 'Sign in to play ranked games.',
  FEATURE_DISABLED: 'This sign-in option is not available.',
  INTERNAL: 'Something went wrong on the server. Please try again.',
};

/** A message for the player; server codes are translated here, not shown raw. */
export function errorMessage(error: unknown): string {
  if (!isApiError(error)) return 'Something went wrong. Please try again.';
  if (error.code === 'RATE_LIMITED') {
    const retry = error.details?.retryAfterSec;
    return typeof retry === 'number'
      ? `Too many attempts, try again in ${String(retry)} s.`
      : 'Too many attempts, try again later.';
  }
  return MESSAGES[error.code] ?? error.message;
}
