import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmDialog from '../components/common/ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders nothing when isOpen is false', () => {
    render(<ConfirmDialog isOpen={false} title="Delete risk" message="Are you sure?" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByText('Delete risk')).not.toBeInTheDocument();
  });

  it('renders the title and message when open', () => {
    render(<ConfirmDialog isOpen title="Delete risk" message="Are you sure?" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Delete risk')).toBeInTheDocument();
    expect(screen.getByText('Are you sure?')).toBeInTheDocument();
  });

  it('calls onConfirm when the confirm button is clicked', async () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog isOpen title="t" message="m" confirmText="Delete" onConfirm={onConfirm} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByText('Delete'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when the cancel button is clicked', async () => {
    const onCancel = vi.fn();
    render(<ConfirmDialog isOpen title="t" message="m" onConfirm={vi.fn()} onCancel={onCancel} />);
    await userEvent.click(screen.getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('uses the danger button style when tone is danger', () => {
    render(<ConfirmDialog isOpen title="t" message="m" confirmText="Delete" tone="danger" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('Delete')).toHaveClass('btn-danger');
  });

  it('defaults to the primary button style', () => {
    render(<ConfirmDialog isOpen title="t" message="m" confirmText="OK" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByText('OK')).toHaveClass('btn-primary');
  });
});
