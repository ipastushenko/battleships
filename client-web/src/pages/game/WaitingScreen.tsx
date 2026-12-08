import { useState } from 'react';

import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useAction } from '@/hooks/useAction';
import type { GameView } from '@/models/game.model';
import { gameService } from '@/services/game.service';

import styles from './game-page.module.css';

const COPIED_MESSAGE_MS = 2_000;

/** The room exists; share the link or code until the second player joins. */
export function WaitingScreen({
  game,
  onChange,
}: {
  game: GameView;
  onChange: (game: GameView) => void;
}) {
  const link = `${window.location.origin}/game/${game.gameUid}`;
  const [copied, setCopied] = useState(false);
  const cancel = useAction(async () => {
    onChange(await gameService.cancel(game.gameUid));
  });
  const canShare = typeof navigator.share === 'function';

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
    }, COPIED_MESSAGE_MS);
  }

  return (
    <section className={styles.panel}>
      <h1 className={styles.title}>Waiting for your opponent…</h1>
      <p>Send this link to a friend:</p>
      <div className={styles.row}>
        <input className={styles.linkBox} value={link} readOnly aria-label="Invite link" />
        <Button onClick={() => void copy().catch(() => undefined)}>
          {copied ? 'Copied!' : 'Copy link'}
        </Button>
        {canShare && (
          <Button
            onClick={() =>
              void navigator
                .share({ title: 'Battleship', text: "Let's play Battleship", url: link })
                .catch(() => undefined)
            }
          >
            Share
          </Button>
        )}
      </div>
      {game.code && (
        <p>
          or tell them the room code: <strong className={styles.code}>{game.code}</strong>
        </p>
      )}
      <div className={styles.menu}>
        <Button variant="danger" disabled={cancel.pending} onClick={() => void cancel.run()}>
          Cancel room
        </Button>
      </div>
      <ErrorMessage message={cancel.error} />
    </section>
  );
}
