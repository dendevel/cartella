import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { DatePeriod } from '@cartella/shared';
import PeriodFields from './PeriodFields.js';

function Harness({ initial }: { initial: string }) {
  const [state, setState] = useState<{ dateRange: string; period?: DatePeriod }>({ dateRange: initial });
  return (
    <>
      <PeriodFields
        dateRange={state.dateRange}
        period={state.period}
        onChange={(period, dateRange) => setState({ period, dateRange })}
      />
      <output data-testid="text">{state.dateRange}</output>
      <output data-testid="period">{JSON.stringify(state.period ?? null)}</output>
    </>
  );
}

describe('PeriodFields', () => {
  it('fills von/bis/aktuell from legacy text and keeps the German text in sync', async () => {
    const user = userEvent.setup();
    render(<Harness initial="09/2016--heute" />);

    expect(screen.getByLabelText('Zeitraum von')).toHaveValue('09/2016');
    expect(screen.getByLabelText('Zeitraum bis')).toBeDisabled();
    expect(screen.getByLabelText('aktuell')).toBeChecked();

    await user.selectOptions(screen.getByLabelText('Zeitraum Schreibweise'), 'since');
    expect(screen.getByTestId('text')).toHaveTextContent('seit 09/2016');

    await user.click(screen.getByLabelText('aktuell'));
    await user.type(screen.getByLabelText('Zeitraum bis'), '12/2020');
    expect(screen.getByTestId('text')).toHaveTextContent('09/2016--12/2020');
    expect(JSON.parse(screen.getByTestId('period').textContent!)).toEqual({ from: '09/2016', to: '12/2020' });
  });
});
