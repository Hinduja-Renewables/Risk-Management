import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MultiSelect from '../components/common/MultiSelect';

const options = [
  { id: 1, label: 'O&M' },
  { id: 2, label: 'EHS' },
  { id: 3, label: 'Finance' },
];

const setup = (props = {}) =>
  render(
    <MultiSelect
      options={options}
      selected={[]}
      onChange={() => {}}
      placeholder="-- Choose departments --"
      {...props}
    />,
  );

describe('MultiSelect', () => {
  it('shows the placeholder until something is selected', () => {
    setup();
    expect(screen.getByText('-- Choose departments --')).toBeInTheDocument();
  });

  it('names a small selection and counts a large one', () => {
    const { rerender } = setup({ selected: [1, 2] });
    expect(screen.getByText('O&M, EHS')).toBeInTheDocument();

    rerender(<MultiSelect options={options} selected={[1, 2, 3]} onChange={() => {}} />);
    expect(screen.getByText('3 selected')).toBeInTheDocument();
  });

  // A caller can filter `options` while keeping ids selected that are no longer
  // listed -- the trigger must still report the true count, not a short name.
  it('counts selections that are filtered out of options', () => {
    setup({ options: [options[0]], selected: [1, 2] });
    expect(screen.getByText('2 selected')).toBeInTheDocument();
  });

  it('adds and removes ids as boxes are toggled', async () => {
    const onChange = vi.fn();
    setup({ selected: [2], onChange });

    await userEvent.click(screen.getByRole('button'));
    await userEvent.click(screen.getByLabelText('Finance'));
    expect(onChange).toHaveBeenCalledWith([2, 3]);

    await userEvent.click(screen.getByLabelText('EHS'));
    expect(onChange).toHaveBeenCalledWith([]);
  });
});
