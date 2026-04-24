import '@testing-library/jest-dom';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Reset jsdom environment after each test
afterEach(() => {
  cleanup();
});
