import { useId, useState, type SyntheticEvent } from 'react';
import { Link, useNavigate } from 'react-router';

import { Button } from '@/components/common/Button';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { RankedPanel } from '@/components/rating/RankedPanel';
import { useAction } from '@/hooks/useAction';
import { useActiveGames } from '@/hooks/useActiveGames';
import { useConnection } from '@/hooks/useConnection';
import { useRankedQueue } from '@/hooks/useRankedQueue';
import { useSessionPlayer } from '@/hooks/useSession';
import type { AiLevel, GameView } from '@/models/game.model';
import { gameService } from '@/services/game.service';
import { aiLevelName, opponentName } from '@/utils/labels';

import styles from './home-page.module.css';

const AI_LEVELS: readonly AiLevel[] = ['easy', 'normal', 'hard'];
const ROOM_CODE_LENGTH = 6;

const STATUS_TEXT: Record<GameView['status'], string> = {
  waiting: 'waiting for a player',
  placement: 'placing ships',
  playing: 'in battle',
  finished: 'finished',
  cancelled: 'cancelled',
};

export function HomePage() {
  const player = useSessionPlayer();
  return (
    <main className={styles.page}>
      <Ranked isAccount={player.kind === 'account'} rating={player.rating} />
      <Lobby playerUid={player.uid} />
    </main>
  );
}

function Ranked({ isAccount, rating }: { isAccount: boolean; rating: number | null }) {
  const connection = useConnection();
  const ranked = useRankedQueue();
  return (
    <section className={styles.panel}>
      <h2>Ranked match</h2>
      <RankedPanel
        isAccount={isAccount}
        rating={rating}
        state={ranked.state}
        disabled={connection !== 'connected'}
        pending={ranked.pending}
        error={ranked.error}
        onStart={() => void ranked.start()}
        onCancel={() => void ranked.cancel()}
      />
      <p>
        <Link to="/leaderboard">See the leaderboard</Link>
      </p>
    </section>
  );
}

function Lobby({ playerUid }: { playerUid: string }) {
  const navigate = useNavigate();
  const connection = useConnection();
  const activeGames = useActiveGames(playerUid);
  const [level, setLevel] = useState<AiLevel>('normal');
  const [code, setCode] = useState('');
  const levelId = useId();
  const codeId = useId();
  const action = useAction(async (start: () => Promise<GameView>) => {
    const game = await start();
    await navigate(`/game/${game.gameUid}`);
  });
  const busy = action.pending || connection !== 'connected';

  function joinByCode(event: SyntheticEvent): void {
    event.preventDefault();
    void action.run(() => gameService.join({ code: code.trim().toUpperCase() }));
  }

  return (
    <>
      <section className={styles.panel}>
        <h2>Play with a friend</h2>
        <div className={styles.row}>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => void action.run(() => gameService.create({ vsComputer: false }))}
          >
            Create room
          </Button>
          <Button disabled={busy} onClick={() => void action.run(() => gameService.quickMatch())}>
            Quick match
          </Button>
        </div>
        <form className={styles.row} onSubmit={joinByCode}>
          <label htmlFor={codeId}>Room code</label>
          <input
            id={codeId}
            className={styles.code}
            value={code}
            maxLength={ROOM_CODE_LENGTH}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
            }}
          />
          <Button type="submit" disabled={busy || code.trim().length !== ROOM_CODE_LENGTH}>
            Join
          </Button>
        </form>
      </section>

      <section className={styles.panel}>
        <h2>Play against the computer</h2>
        <div className={styles.row}>
          <label htmlFor={levelId}>Level</label>
          <select
            id={levelId}
            value={level}
            onChange={(event) => {
              setLevel(event.target.value as AiLevel);
            }}
          >
            {AI_LEVELS.map((value) => (
              <option key={value} value={value}>
                {aiLevelName(value)}
              </option>
            ))}
          </select>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() =>
              void action.run(() => gameService.create({ vsComputer: true, aiLevel: level }))
            }
          >
            Start
          </Button>
        </div>
      </section>

      <ErrorMessage message={action.error} />

      {activeGames.length > 0 && (
        <section className={styles.panel}>
          <h2>Continue game</h2>
          <ul className={styles.games}>
            {activeGames.map((game) => (
              <li key={game.gameUid}>
                <Link to={`/game/${game.gameUid}`}>
                  {game.status === 'waiting' ? 'Your room' : `vs ${opponentName(game)}`}
                </Link>{' '}
                <span className={styles.muted}>— {STATUS_TEXT[game.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
