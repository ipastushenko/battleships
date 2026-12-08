import { PlayerRepresenter, type PlayerSelfData } from './player.representer.js';
import { represent, type Representation } from './representation.js';

export type SessionBody = Representation<{
  accessToken: string;
  accessTokenExpiresInSec: number;
  player: PlayerSelfData;
  /** Only for native clients, which can't use the httpOnly cookie. */
  refreshToken?: string;
}>;

interface SessionSource {
  player: Parameters<typeof PlayerRepresenter.selfData>[0];
  accessToken: string;
  accessTokenExpiresInSec: number;
}

/** Sign-in responses. The refresh token goes into an httpOnly cookie, not the body (browsers). */
export const AuthRepresenter = {
  session(source: SessionSource, rating: number | null, refreshTokenForBody?: string): SessionBody {
    return represent({
      accessToken: source.accessToken,
      accessTokenExpiresInSec: source.accessTokenExpiresInSec,
      player: PlayerRepresenter.selfData(source.player, rating),
      ...(refreshTokenForBody ? { refreshToken: refreshTokenForBody } : {}),
    });
  },
};
