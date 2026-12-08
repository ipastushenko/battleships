import { useEffect, useState } from 'react';

export const REPLAY_STEP_MS = 700;

/** Replay position over `total` moves, starting at the end; autoplay steps forward on a timer. */
export function useReplay(total: number) {
  const [step, setStep] = useState(total);
  const [playRequested, setPlaying] = useState(false);
  // autoplay stops by itself at the last move
  const playing = playRequested && step < total;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      setStep((s) => Math.min(total, s + 1));
    }, REPLAY_STEP_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [playing, step, total]);

  const goTo = (next: number): void => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(total, next)));
  };

  return {
    step,
    total,
    playing,
    first: () => {
      goTo(0);
    },
    back: () => {
      goTo(step - 1);
    },
    forward: () => {
      goTo(step + 1);
    },
    last: () => {
      goTo(total);
    },
    togglePlay: () => {
      if (playing) {
        setPlaying(false);
        return;
      }
      // playing from the end starts over
      if (step >= total) setStep(0);
      setPlaying(true);
    },
  };
}
