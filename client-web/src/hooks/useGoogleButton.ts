import { useEffect, useRef } from 'react';

import { renderGoogleButton } from '@/api/google-identity';
import { env } from '@/config/env';

/**
 * Renders Google's sign-in button into the returned ref's element (when Google sign-in is
 * configured). `onCredential` receives the ID token to send to the server.
 */
export function useGoogleButton(onCredential: (credential: string) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);

  useEffect(() => {
    callback.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    const container = ref.current;
    if (!container || !env.googleClientId) return;
    renderGoogleButton(container, env.googleClientId, (credential) => {
      callback.current(credential);
    }).catch(() => {
      container.textContent = 'Google sign-in is unavailable right now.';
    });
  }, []);

  return { ref, enabled: env.googleClientId !== '' };
}
