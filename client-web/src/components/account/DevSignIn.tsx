import { NameForm } from '@/components/common/NameForm';
import { env } from '@/config/env';
import { useDevSignIn } from '@/hooks/useSession';

/** Local-testing account sign-in (no Google). Shown only when VITE_DEV_LOGIN is on. */
export function DevSignIn() {
  const action = useDevSignIn();
  if (!env.devLogin) return null;
  return (
    <NameForm
      label="Dev account name"
      submitLabel="Dev sign-in"
      pending={action.pending}
      error={action.error}
      onSubmit={(nickname) => void action.run(nickname)}
    />
  );
}
