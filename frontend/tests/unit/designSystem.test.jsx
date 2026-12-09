import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { MemoryRouter } from 'react-router-dom';
import { ModeDial } from '../../src/components/ModeDial.jsx';
import { RadioToastStack } from '../../src/components/RadioToast.jsx';
import { EmptyState } from '../../src/components/EmptyState.jsx';
import { ErrorState } from '../../src/components/ErrorState.jsx';
import { RulerSkeleton } from '../../src/components/RulerSkeleton.jsx';
import { SplitFlapNumber } from '../../src/components/SplitFlapNumber.jsx';
import Styleguide from '../../src/pages/Styleguide.jsx';
import { useToastStore } from '../../src/stores/toastStore.js';

describe('F1 Design System', () => {
  it('ModeDial supports arrow-key navigation with radiogroup semantics', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const options = [
      { value: 'QUOTES', label: 'Quotes' },
      { value: 'CODE', label: 'Code' },
      { value: 'NUMBERS', label: 'Numbers' },
    ];

    render(<ModeDial options={options} value="QUOTES" onChange={onChange} label="Mode" />);

    const group = screen.getByRole('radiogroup', { name: 'Mode' });
    expect(group).toBeInTheDocument();

    const first = screen.getByRole('radio', { name: 'Quotes' });
    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith('CODE');

    await user.keyboard('{End}');
    expect(onChange).toHaveBeenCalledWith('NUMBERS');
  });

  it('RadioToastStack enforces max 3 stacked toasts and aria-live polite', () => {
    useToastStore.getState().clear();
    useToastStore.getState().push('Msg 1', 'info', 0);
    useToastStore.getState().push('Msg 2', 'warn', 0);
    useToastStore.getState().push('Msg 3', 'error', 0);
    useToastStore.getState().push('Msg 4', 'info', 0);

    const { container } = render(<RadioToastStack />);
    const live = container.querySelector('[aria-live="polite"]');
    expect(live).toBeInTheDocument();
    expect(screen.queryByText(/Msg 1/)).not.toBeInTheDocument();
    expect(screen.getByText(/Msg 2/)).toBeInTheDocument();
    expect(screen.getByText(/Msg 4/)).toBeInTheDocument();
  });

  it('renders EmptyState, ErrorState, RulerSkeleton, and SplitFlapNumber', () => {
    const onRetry = vi.fn();
    render(
      <div>
        <EmptyState title="No laps yet." />
        <ErrorState code="ROOM_FULL" onRetry={onRetry} />
        <RulerSkeleton rows={2} label="Scanning" />
        <SplitFlapNumber value="128" unit="WPM" />
      </div>
    );
    expect(screen.getByText('No laps yet.')).toBeInTheDocument();
    expect(screen.getByText(/FAULT \/\/ ROOM_FULL/)).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Scanning' })).toBeInTheDocument();
    expect(screen.getByText('WPM')).toBeInTheDocument();
  });

  it('Styleguide has zero serious or critical axe accessibility violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <Styleguide />
      </MemoryRouter>
    );
    const results = await axe.run(container);
    const serious = results.violations.filter(
      (v) => v.impact === 'serious' || v.impact === 'critical'
    );
    expect(serious).toEqual([]);
  });
});
