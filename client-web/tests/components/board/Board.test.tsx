import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Board } from '@/components/board/Board';

describe('Board', () => {
  it('renders size×size cells with coordinate labels', () => {
    render(<Board title="Your fleet" size={10} />);
    expect(screen.getAllByRole('gridcell')).toHaveLength(100);
    expect(screen.getAllByRole('columnheader').map((el) => el.textContent)).toEqual(
      'ABCDEFGHIJ'.split(''),
    );
    expect(screen.getByRole('gridcell', { name: 'B5' })).toBeInTheDocument();
  });

  it('adapts to other board sizes from the rules', () => {
    render(<Board title="Big" size={12} />);
    expect(screen.getAllByRole('gridcell')).toHaveLength(144);
    expect(screen.getByRole('gridcell', { name: 'L12' })).toBeInTheDocument();
  });
});
