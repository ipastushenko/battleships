import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useGoogleButton } from '@/hooks/useGoogleButton';
import { useGoogleSignIn } from '@/hooks/useSession';

/** Google's "Sign in with Google" button; renders nothing when Google sign-in isn't configured. */
export function GoogleSignIn() {
  const action = useGoogleSignIn();
  const { ref, enabled } = useGoogleButton((credential) => void action.run(credential));
  if (!enabled) return null;
  return (
    <div>
      <div ref={ref} aria-busy={action.pending} />
      <ErrorMessage message={action.error} />
    </div>
  );
}
