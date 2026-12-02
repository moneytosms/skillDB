import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportPromptDialog } from './ExportPromptDialog';

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

const PROMPT = 'You are a coach.';
const TRANSCRIPT = 'User: hello. Coach: hi';

const renderDialog = (open = true, onClose = vi.fn()) =>
  render(<ExportPromptDialog open={open} onClose={onClose} promptText={PROMPT} transcriptText={TRANSCRIPT} />);

const tab = (name: string) => screen.getByRole('tab', { name });

describe('ExportPromptDialog', () => {
  beforeEach(() => {
    toastSuccess.mockReset();
    toastError.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders nothing when closed', () => {
    renderDialog(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the prompt text by default and the tokens estimate', () => {
    renderDialog();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(PROMPT)).toBeTruthy();
    expect(tab('Prompt').getAttribute('aria-selected')).toBe('true');
    expect(tab('Transcript').getAttribute('aria-selected')).toBe('false');
    expect(screen.getByText(`~${Math.ceil(PROMPT.length / 4)} tokens`)).toBeTruthy();
  });

  it('switches to the transcript tab', () => {
    renderDialog();
    fireEvent.click(tab('Transcript'));
    expect(screen.getByText(TRANSCRIPT)).toBeTruthy();
    expect(screen.queryByText(PROMPT)).toBeNull();
    expect(tab('Transcript').getAttribute('aria-selected')).toBe('true');
    expect(tab('Prompt').getAttribute('aria-selected')).toBe('false');
  });

  it('copies the active text to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Copied'));
    expect(writeText).toHaveBeenLastCalledWith(PROMPT);

    fireEvent.click(tab('Transcript'));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(TRANSCRIPT));
  });

  it('reports a copy failure', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Copy failed'));
  });

  it('downloads the active tab as a markdown file', () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:mock');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURL,
      configurable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURL,
      configurable: true,
    });
    const clicked: HTMLAnchorElement[] = [];
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
    });

    renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Download .md' }));
    expect(clicked).toHaveLength(1);
    expect(clicked[0].download).toBe('coach-prompt.md');
    expect(clicked[0].href).toBe('blob:mock');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob.type).toBe('text/markdown');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock');

    fireEvent.click(tab('Transcript'));
    fireEvent.click(screen.getByRole('button', { name: 'Download .md' }));
    expect(clicked[1].download).toBe('coach-transcript.md');

    clickSpy.mockRestore();
  });
});
