import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import RiskForm from '../RiskForm';
import axios from 'axios';

vi.mock('axios');

describe('RiskForm', () => {
  it('submits the form successfully and shows success message', async () => {
    axios.get.mockResolvedValue({ data: [{ id: 1, name: 'Project 1' }] });
    axios.post.mockResolvedValue({ data: { id: 1 } });

    render(<RiskForm />);

    // Wait for projects to load
    await waitFor(() => expect(screen.getByText('Select a project')).toBeInTheDocument());

    // Fill the form
    fireEvent.change(screen.getByLabelText(/Project/i), { target: { value: '1' } });
    fireEvent.change(screen.getByPlaceholderText(/e.g. Budget Overrun/i), { target: { value: 'Test Risk' } });
    fireEvent.change(screen.getByPlaceholderText(/Detailed description/i), { target: { value: 'Test Description' } });
    
    // Submit
    fireEvent.click(screen.getByRole('button', { name: /Submit Risk Entry/i }));

    // Check for success message
    await waitFor(() => {
      expect(screen.getByText(/Risk entry saved successfully!/i)).toBeInTheDocument();
    });
  });
});
