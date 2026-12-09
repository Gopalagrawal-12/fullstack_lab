import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OffTrack from '../../src/pages/OffTrack.jsx';
import { config, getLicenceTier } from '../../src/config.js';
import { copy, getErrorCopy, getReasonCopy } from '../../src/copy.js';

describe('F0 scaffold', () => {
  it('renders 404 OffTrack page with Pit Wall voice', () => {
    render(
      <MemoryRouter>
        <OffTrack />
      </MemoryRouter>
    );
    expect(screen.getByText(copy.status.offTrack)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /starting grid/i })).toHaveAttribute('href', '/');
  });

  it('derives licence tiers and error/reason copy cleanly', () => {
    expect(getLicenceTier(0).name).toBe('Rookie');
    expect(getLicenceTier(75).name).toBe('National');
    expect(getLicenceTier(135).name).toBe('Elite');
    expect(getErrorCopy('ROOM_FULL')).toBe(copy.errors.ROOM_FULL);
    expect(getReasonCopy('SPEED_CEILING')).toBe('Speed beyond human limit');
    expect(config.modes).toEqual(['QUOTES', 'CODE', 'HINGLISH', 'NUMBERS']);
  });
});
