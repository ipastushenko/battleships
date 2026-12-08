import { useLocation } from 'react-router';

import { DevSignIn } from '@/components/account/DevSignIn';
import { GoogleSignIn } from '@/components/account/GoogleSignIn';
import { NameForm } from '@/components/common/NameForm';
import { env } from '@/config/env';
import { useGuestSignIn } from '@/hooks/useSession';

import styles from './welcome-page.module.css';

/** Shown while signed out, on any address: sign in, or play as a guest. */
export function WelcomePage() {
  const { pathname } = useLocation();
  const guest = useGuestSignIn();
  const invited = pathname.startsWith('/game/');
  const hasAccountSignIn = env.googleClientId !== '' || env.devLogin;

  return (
    <main className={styles.page}>
      <h1>Battleship</h1>
      {invited && <p>You were invited to a game. Sign in or enter a name to continue.</p>}

      {hasAccountSignIn && (
        <section className={styles.panel}>
          <h2>Sign in</h2>
          <p className={styles.muted}>An account keeps a rating and can play ranked matches.</p>
          <GoogleSignIn />
          <DevSignIn />
        </section>
      )}

      <section className={styles.panel}>
        <h2>Play as a guest</h2>
        <p className={styles.muted}>Unrated games. You can sign in later and keep them.</p>
        <NameForm
          submitLabel="Continue"
          pending={guest.pending}
          error={guest.error}
          onSubmit={(nickname) => void guest.run(nickname)}
        />
      </section>
    </main>
  );
}
