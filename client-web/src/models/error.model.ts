/** Error codes the server may answer with. */
export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHORIZED'
  | 'TOKEN_EXPIRED'
  | 'SESSION_EXPIRED'
  | 'ACCOUNT_REQUIRED'
  | 'FEATURE_DISABLED'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'SERVER_NOT_READY'
  | 'GAME_NOT_FOUND'
  | 'GAME_FULL'
  | 'GAME_WRONG_PHASE'
  | 'NOT_YOUR_TURN'
  | 'CELL_ALREADY_SHOT'
  | 'INVALID_FLEET'
  | 'OPPONENT_OFFLINE'
  | 'RULES_VERSION_NOT_PLAYABLE'
  | 'CONFLICT'
  | 'INTERNAL'
  | 'NETWORK';

export interface ApiErrorBody {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
}
