import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import EmptyState from '../components/common/EmptyState';

describe('EmptyState', () => {
  it('renders title and description', () => {
    render(<EmptyState title="No risks yet" description="Add your first risk to get started." />);
    expect(screen.getByText('No risks yet')).toBeInTheDocument();
    expect(screen.getByText('Add your first risk to get started.')).toBeInTheDocument();
  });

  it('renders the optional action when provided', () => {
    render(<EmptyState title="No risks yet" description="d" action={<button type="button">Add risk</button>} />);
    expect(screen.getByText('Add risk')).toBeInTheDocument();
  });

  it('omits the action slot when none is provided', () => {
    const { container } = render(<EmptyState title="No risks yet" description="d" />);
    expect(container.querySelector('.mt-3')).not.toBeInTheDocument();
  });
});
