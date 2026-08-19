import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DataTable from '../components/common/DataTable';

const columns = [
  { key: 'name', label: 'Name' },
  { key: 'stage', label: 'Stage', filterType: 'select', filterOptions: ['Live', 'Draft'] },
  { key: 'score', label: 'Score' },
];

const rows = [
  { id: 1, name: 'Alpha', stage: 'Live', score: 3 },
  { id: 2, name: 'Beta', stage: 'Draft', score: 1 },
  { id: 3, name: 'Gamma', stage: 'Live', score: 2 },
];

const setup = (props = {}) =>
  render(<DataTable columns={columns} rows={rows} rowKey="id" {...props} />);

describe('DataTable', () => {
  it('filters on the global search box', async () => {
    setup();
    await userEvent.type(screen.getByPlaceholderText('Search all columns...'), 'gam');
    expect(screen.getByText('Gamma')).toBeInTheDocument();
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
  });

  it('filters on a per-column select filter', async () => {
    setup();
    // Second filter button belongs to the Stage column.
    await userEvent.click(screen.getAllByRole('button', { name: '' })[1]);
    await userEvent.selectOptions(screen.getByRole('combobox'), 'Draft');
    expect(screen.getByText('Beta')).toBeInTheDocument();
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument();
  });

  it('sorts by a column and reverses on a second click', async () => {
    setup();
    const scoreHeader = screen.getByRole('button', { name: /Score/ });
    await userEvent.click(scoreHeader);
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Beta');
    await userEvent.click(scoreHeader);
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Alpha');
  });

  it('pages the rows and hides pagination when everything fits', async () => {
    const { rerender } = setup({ pageSize: 2 });
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.queryByText('Gamma')).not.toBeInTheDocument();

    await userEvent.click(screen.getByText('Page 1 of 2').nextSibling);
    expect(screen.getByText('Gamma')).toBeInTheDocument();

    rerender(<DataTable columns={columns} rows={rows} rowKey="id" />);
    expect(screen.queryByText(/Page 1 of/)).not.toBeInTheDocument();
  });

  it('freezes columns marked sticky', () => {
    const { container } = render(
      <DataTable
        columns={[{ key: 'name', label: 'Name', width: '100px', sticky: 'left' }, ...columns.slice(1)]}
        rows={rows}
        rowKey="id"
      />
    );
    const firstCell = container.querySelector('tbody td');
    expect(firstCell).toHaveStyle({ position: 'sticky', left: '0px' });
  });
});
