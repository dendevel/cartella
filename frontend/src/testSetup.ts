import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';

// The UI language follows the browser when not set explicitly (see
// src/i18n). jsdom reports en-US; the existing tests assert the German texts,
// so they run with a German browser locale. i18n.test.tsx covers English.
Object.defineProperty(window.navigator, 'languages', { value: ['de-DE'], configurable: true });
Object.defineProperty(window.navigator, 'language', { value: 'de-DE', configurable: true });

// Explicit unmount between tests: @testing-library/react's own auto-cleanup
// hooks into a global `afterEach`, which only exists if vitest's `globals`
// option is enabled. This project keeps `globals: false` (matching the
// backend's explicit-import test style), so cleanup is wired up by hand.
//
// Mock call history is reset globally too, so a test asserting
// toHaveBeenCalledTimes() never depends on how many tests ran before it in
// the same file (found necessary the hard way in CoverLetterEditorPage.test.tsx,
// which had grown its own local vi.clearAllMocks() to compensate).
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
