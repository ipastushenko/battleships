import { useState } from 'react';

import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useAction } from '@/hooks/useAction';
import type { GameView } from '@/models/game.model';
import { gameService } from '@/services/game.service';
import { loadSeatToken } from '@/services/seat-token.storage';

import styles from './game-page.module.css';

/** "Continue on another device" and "Resign". */
export function GameMenu({
  game,
  onChange,
}: {
  game: GameView;
  onChange: (game: GameView) => void;
}) {
  const [deviceLink, setDeviceLink] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const resign = useAction(async () => {
    onChange(await gameService.resign(game.gameUid));
  });
  const seatToken = loadSeatToken(game.gameUid);

  return (
    <div className={styles.panel}>
      <div className={styles.menu}>
        {seatToken && (
          <Button
            onClick={() => {
              setDeviceLink(
                `${window.location.origin}/game/${game.gameUid}?seat=${encodeURIComponent(seatToken)}`,
              );
            }}
          >
            Continue on another device
          </Button>
        )}
        {confirming ? (
          <>
            <Button variant="danger" disabled={resign.pending} onClick={() => void resign.run()}>
              Yes, give up
            </Button>
            <Button
              onClick={() => {
                setConfirming(false);
              }}
            >
              Keep playing
            </Button>
          </>
        ) : (
          <Button
            variant="danger"
            onClick={() => {
              setConfirming(true);
            }}
          >
            Resign
          </Button>
        )}
      </div>
      {deviceLink && (
        <div className={styles.row}>
          <p className={styles.muted}>
            Open this link on your other device. Keep it private: it lets anyone take your seat.
          </p>
          <input
            className={styles.linkBox}
            value={deviceLink}
            readOnly
            aria-label="Link for another device"
          />
        </div>
      )}
      <ErrorMessage message={resign.error} />
    </div>
  );
}
