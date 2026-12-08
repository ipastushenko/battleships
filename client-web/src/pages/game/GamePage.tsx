import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { RankedHeader } from '@/components/rating/RankedHeader';
import { useGame } from '@/hooks/useGame';
import { useRatingSync, useSessionPlayer } from '@/hooks/useSession';

import { BattleScreen } from './BattleScreen';
import styles from './game-page.module.css';
import { JoinScreen } from './JoinScreen';
import { PlacementScreen } from './PlacementScreen';
import { ResultScreen } from './ResultScreen';
import { WaitingScreen } from './WaitingScreen';

/** /game/:gameUid — shows the screen that matches the game phase and this player's seat. */
export function GamePage() {
  const { gameUid = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  // the seat secret is read once, then removed from the address bar so it isn't shared by accident
  const [seatToken] = useState(() => searchParams.get('seat'));
  const player = useSessionPlayer();
  const { state, apply } = useGame(gameUid, player.uid, seatToken);
  useRatingSync(state.kind === 'seated' ? state.game : null);

  useEffect(() => {
    if (searchParams.has('seat')) setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  return (
    <main className={styles.page}>
      {(() => {
        switch (state.kind) {
          case 'loading':
            return <p>Loading game…</p>;
          case 'error':
            return <Message text={state.message} />;
          case 'full':
            return <Message text="This game already has two players." />;
          case 'joinable':
            return <JoinScreen preview={state.preview} onJoined={apply} />;
          case 'seated': {
            const { game } = state;
            const live = game.status === 'placement' || game.status === 'playing';
            const info = game.rated && live && <RankedHeader game={game} />;
            switch (game.status) {
              case 'waiting':
                return <WaitingScreen game={game} onChange={apply} />;
              case 'placement':
                return (
                  <>
                    {info}
                    <PlacementScreen key={game.gameUid} game={game} onChange={apply} />
                  </>
                );
              case 'playing':
                return (
                  <>
                    {info}
                    <BattleScreen game={game} onChange={apply} />
                  </>
                );
              case 'finished':
              case 'cancelled':
                return <ResultScreen game={game} />;
            }
          }
        }
      })()}
    </main>
  );
}

function Message({ text }: { text: string }) {
  return (
    <section>
      <p role="alert">{text}</p>
      <Link to="/">Back to the start</Link>
    </section>
  );
}
