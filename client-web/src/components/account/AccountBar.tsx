import { useState } from 'react';
import { Link } from 'react-router';

import { NameForm } from '@/components/common/NameForm';
import { env } from '@/config/env';
import { useRename, useSessionPlayer, useSignOut } from '@/hooks/useSession';

import styles from './account-bar.module.css';
import { DevSignIn } from './DevSignIn';
import { GoogleSignIn } from './GoogleSignIn';

/** Top bar: who is playing, their rating, rename, upgrade a guest to an account, sign out. */
export function AccountBar() {
  const player = useSessionPlayer();
  const [editing, setEditing] = useState(false);
  const [upgrading, setUpgrading] = useState(false);
  const renameAction = useRename();
  const signOutAction = useSignOut();
  const isGuest = player.kind === 'guest';
  const canUpgrade = isGuest && (env.googleClientId !== '' || env.devLogin);

  return (
    <header className={styles.bar}>
      <div className={styles.row}>
        <Link to="/" className={styles.home}>
          Battleship
        </Link>
        <Link to="/leaderboard">Leaderboard</Link>
        <span className={styles.spacer} />
        <span>
          <strong>{player.nickname}</strong>{' '}
          <span className={styles.badge}>
            {player.rating === null ? 'Guest' : `Rating ${String(player.rating)}`}
          </span>
        </span>
        <button
          type="button"
          className={styles.link}
          onClick={() => {
            setEditing((value) => !value);
          }}
        >
          rename
        </button>
        {canUpgrade && (
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setUpgrading((value) => !value);
            }}
          >
            sign in
          </button>
        )}
        <button
          type="button"
          className={styles.link}
          disabled={signOutAction.pending}
          onClick={() => void signOutAction.run()}
        >
          sign out
        </button>
      </div>
      {editing && (
        <NameForm
          initialName={player.nickname}
          submitLabel="Save"
          pending={renameAction.pending}
          error={renameAction.error}
          onSubmit={(nickname) => {
            void renameAction.run(nickname).then((saved) => {
              if (saved) setEditing(false);
            });
          }}
        />
      )}
      {isGuest && upgrading && (
        <div className={styles.upgrade}>
          <p className={styles.muted}>
            Sign in to keep your games under an account and play ranked matches.
          </p>
          <GoogleSignIn />
          <DevSignIn />
        </div>
      )}
    </header>
  );
}
