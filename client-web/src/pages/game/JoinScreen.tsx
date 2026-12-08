import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useAction } from '@/hooks/useAction';
import type { GameView, OpenResult } from '@/models/game.model';
import { gameService } from '@/services/game.service';

import styles from './game-page.module.css';

type Preview = Extract<OpenResult, { kind: 'joinable' }>['preview'];

/** Someone opened an invite link: show who invites and let them take the second seat. */
export function JoinScreen({
  preview,
  onJoined,
}: {
  preview: Preview;
  onJoined: (game: GameView) => void;
}) {
  const join = useAction(async () => {
    onJoined(await gameService.join({ gameUid: preview.gameUid }));
  });
  return (
    <section className={styles.panel}>
      <h1 className={styles.title}>{preview.hostNickname ?? 'Someone'} invites you to a battle</h1>
      <p className={styles.muted}>
        {preview.rules.boardSize}×{preview.rules.boardSize} board · rules v{preview.rules.version}
      </p>
      <Button variant="primary" disabled={join.pending} onClick={() => void join.run()}>
        Join game
      </Button>
      <ErrorMessage message={join.error} />
    </section>
  );
}
