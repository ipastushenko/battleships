import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RankedPanel } from '@/components/rating/RankedPanel';

const base = {
  rating: 1000,
  disabled: false,
  pending: false,
  error: null,
  onStart: () => undefined,
  onCancel: () => undefined,
};

describe('RankedPanel', () => {
  it('asks guests to sign in', () => {
    render(<RankedPanel {...base} isAccount={false} state={{ phase: 'idle' }} />);
    expect(screen.getByText(/Sign in .* to play ranked/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('lets accounts search and shows the search', () => {
    const onStart = vi.fn();
    const { rerender } = render(
      <RankedPanel {...base} isAccount state={{ phase: 'idle' }} onStart={onStart} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Find ranked match' }));
    expect(onStart).toHaveBeenCalledOnce();

    rerender(
      <RankedPanel
        {...base}
        isAccount
        state={{ phase: 'searching', status: { waitingSec: 12, window: 150 } }}
      />,
    );
    expect(screen.getByRole('status').textContent).toContain('0:12 · rating 1000 ± 150');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });
});
