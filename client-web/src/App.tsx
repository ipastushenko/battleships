import { BrowserRouter, Route, Routes } from 'react-router';

import { AccountBar } from '@/components/account/AccountBar';
import { Button } from '@/components/common/Button';
import { ConnectionBanner } from '@/components/common/ConnectionBanner';
import { ConnectionContext, useConnectionWatcher } from '@/hooks/useConnection';
import { useSession } from '@/hooks/useSession';
import { GamePage } from '@/pages/game/GamePage';
import { HomePage } from '@/pages/home/HomePage';
import { LeaderboardPage } from '@/pages/leaderboard/LeaderboardPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { WelcomePage } from '@/pages/welcome/WelcomePage';
import { bootstrapSession } from '@/services/auth.service';

export function App() {
  return (
    <BrowserRouter>
      <SessionGate />
    </BrowserRouter>
  );
}

/** Routes for a signed-in player; the welcome page otherwise (the address is kept). */
function SessionGate() {
  const session = useSession();
  const connection = useConnectionWatcher();

  switch (session.status) {
    case 'loading':
      return <p className="center">Loading…</p>;
    case 'unavailable':
      return (
        <div className="center" role="alert">
          <p>Can’t reach the server.</p>
          <Button onClick={() => void bootstrapSession()}>Try again</Button>
        </div>
      );
    case 'signedOut':
      return <WelcomePage />;
    case 'signedIn':
      return (
        <ConnectionContext value={connection}>
          {connection !== 'connected' && <ConnectionBanner state={connection} />}
          <AccountBar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/game/:gameUid" element={<GamePage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </ConnectionContext>
      );
  }
}
