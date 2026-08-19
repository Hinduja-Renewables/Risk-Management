import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { ToastProvider, useToast } from '../contexts/ToastContext';

const Trigger = () => {
  const { pushToast } = useToast();
  return (
    <button type="button" onClick={() => pushToast({ type: 'success', title: 'Saved', message: 'Risk updated' })}>
      Fire
    </button>
  );
};

describe('ToastContext', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('useToast throws outside of a ToastProvider', () => {
    const BadConsumer = () => {
      useToast();
      return null;
    };
    // Suppress the expected React error boundary console noise for this assertion.
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<BadConsumer />)).toThrow('useToast must be used within ToastProvider');
    spy.mockRestore();
  });

  it('renders a pushed toast with its title and message', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );

    await act(async () => {
      screen.getByText('Fire').click();
    });

    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.getByText('Risk updated')).toBeInTheDocument();
  });

  it('auto-dismisses the toast after its duration elapses', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );

    await act(async () => {
      screen.getByText('Fire').click();
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(3200);
    });
    // Dismissal plays a 250ms exit animation before the toast is unmounted.
    expect(screen.getByText('Saved')).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });

  it('dismisses the toast immediately when clicked', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>
    );

    await act(async () => {
      screen.getByText('Fire').click();
    });
    expect(screen.getByText('Saved')).toBeInTheDocument();

    await act(async () => {
      screen.getByText('Saved').click();
    });

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });
});
