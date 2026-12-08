import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { RatingChange } from '@/components/rating/RatingChange';

describe('RatingChange', () => {
  it('shows a gain', () => {
    render(<RatingChange label="You" before={1000} after={1018} />);
    expect(screen.getByText(/You: 1000 →/).textContent).toBe('You: 1000 → 1018 (+18)');
  });

  it('shows a loss with a minus sign', () => {
    render(<RatingChange label="Boris" before={1000} after={982} />);
    expect(screen.getByText(/Boris: 1000 →/).textContent).toBe('Boris: 1000 → 982 (−18)');
  });
});
