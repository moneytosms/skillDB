import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import OnDevice from './OnDevice';
import { checkCapability, type CapabilityReport } from '../../lib/ondevice/capability';
import { manager } from '../../lib/ondevice/manager';

vi.mock('../../lib/ondevice/capability', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/ondevice/capability')>()),
  checkCapability: vi.fn(),
}));

vi.mock('../../lib/ondevice/manager', () => ({
  manager: {
    state: vi.fn(),
    download: vi.fn(),
    remove: vi.fn(),
    cacheBytes: vi.fn(),
  },
}));

const mocked = {
  checkCapability: vi.mocked(checkCapability),
  state: vi.mocked(manager.state),
  download: vi.mocked(manager.download),
  remove: vi.mocked(manager.remove),
  cacheBytes: vi.mocked(manager.cacheBytes),
};

const withGpu: CapabilityReport = {
  webgpu: { supported: true, adapter: 'Test GPU', shaderF16: true, maxBufferSizeMB: 2048 },
  deviceMemoryGB: 8,
  storage: { freeMB: 50000 },
  promptApi: 'available',
};

const noGpu: CapabilityReport = {
  webgpu: { supported: false, shaderF16: false },
  storage: {},
  promptApi: 'unsupported',
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <OnDevice />
    </MemoryRouter>,
  );

const findCard = async (label: string) => (await screen.findByRole('heading', { level: 3, name: label })).closest('article') as HTMLElement;

beforeEach(() => {
  mocked.checkCapability.mockResolvedValue(withGpu);
  mocked.state.mockResolvedValue('not-downloaded');
  mocked.download.mockResolvedValue(undefined);
  mocked.remove.mockResolvedValue(undefined);
  mocked.cacheBytes.mockResolvedValue(0);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Settings > On-device', () => {
  it('renders the section and every model with its capability rating', async () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 2, name: 'On-device (Beta)' })).toBeTruthy();
    expect(screen.getByText('Beta')).toBeTruthy();
    expect(await screen.findByText(/Yes, Test GPU/)).toBeTruthy();

    const bonsai = await findCard('Bonsai 1.7B (1-bit)');
    expect(within(bonsai).getByText('Ready')).toBeTruthy();
    expect(within(bonsai).getByText('291 MB')).toBeTruthy();
    expect(within(bonsai).getByText('Chat: off', { exact: false })).toBeTruthy();

    const nano = await findCard('Gemini Nano (Chrome)');
    expect(within(nano).getByText('Managed by Chrome')).toBeTruthy();
  });

  it('shows amber reasons for a marginal device', async () => {
    mocked.checkCapability.mockResolvedValue({ ...withGpu, deviceMemoryGB: 2 });
    renderPage();
    const bonsai = await findCard('Bonsai 1.7B (1-bit)');
    expect(await within(bonsai).findByText('Marginal')).toBeTruthy();
    expect(within(bonsai).getByText(/Device memory is 2 GB/)).toBeTruthy();
  });

  it('disables download with the reason when the rating is red', async () => {
    mocked.checkCapability.mockResolvedValue(noGpu);
    renderPage();
    const bonsai = await findCard('Bonsai 1.7B (1-bit)');
    expect(await within(bonsai).findByText('Unsupported')).toBeTruthy();
    expect(within(bonsai).getByText('WebGPU is not available in this browser')).toBeTruthy();
    const button = within(bonsai).getByRole('button', { name: 'Download (291 MB)' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the calm unavailable line without WebGPU and renders without errors', async () => {
    mocked.checkCapability.mockResolvedValue(noGpu);
    mocked.state.mockResolvedValue('unavailable');
    renderPage();
    expect(await screen.findByText('Not available in this browser. The rest of skillDB works as usual.')).toBeTruthy();
    expect(await screen.findAllByText('Unavailable in this browser')).toHaveLength(2);
    expect(screen.getByText('No')).toBeTruthy();
  });

  it('asks for confirmation with the size before downloading', async () => {
    const user = userEvent.setup();
    renderPage();
    const bonsai = await findCard('Bonsai 1.7B (1-bit)');
    await user.click(await within(bonsai).findByRole('button', { name: 'Download (291 MB)' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/about 291 MB/)).toBeTruthy();
    expect(within(dialog).getByText(/huggingface\.co/)).toBeTruthy();
    expect(mocked.download).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mocked.download).not.toHaveBeenCalled();
  });

  it('starts the download only after confirming', async () => {
    const user = userEvent.setup();
    renderPage();
    const bonsai = await findCard('Bonsai 1.7B (1-bit)');
    await user.click(await within(bonsai).findByRole('button', { name: 'Download (291 MB)' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Download' }));

    await waitFor(() => expect(mocked.download).toHaveBeenCalledTimes(1));
    const [model, , signal] = mocked.download.mock.calls[0];
    expect(model.id).toBe('bonsai-1.7b');
    expect(signal).toBeInstanceOf(AbortSignal);
  });

  it('shows progress and cancels the download', async () => {
    const user = userEvent.setup();
    mocked.download.mockImplementation(
      (_m, onProgress, signal) =>
        new Promise<void>((_, reject) => {
          onProgress(0.4);
          signal?.addEventListener('abort', () => reject(new DOMException('Download cancelled', 'AbortError')));
        }),
    );
    renderPage();
    const bonsai = await findCard('Bonsai 1.7B (1-bit)');
    await user.click(await within(bonsai).findByRole('button', { name: 'Download (291 MB)' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Download' }));

    const bar = await within(bonsai).findByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('40');
    expect(within(bonsai).getByText('Downloading 40%')).toBeTruthy();

    await user.click(within(bonsai).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(within(bonsai).queryByRole('progressbar')).toBeNull());
    expect(mocked.download.mock.calls[0][2]?.aborted).toBe(true);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('deletes a downloaded model only after confirming', async () => {
    const user = userEvent.setup();
    mocked.state.mockResolvedValue('ready');
    renderPage();
    const bonsai = await findCard('Bonsai 1.7B (1-bit)');
    await user.click(await within(bonsai).findByRole('button', { name: 'Delete from this device' }));
    expect(mocked.remove).not.toHaveBeenCalled();

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(mocked.remove).toHaveBeenCalledTimes(1));
    expect(mocked.remove.mock.calls[0][0].id).toBe('bonsai-1.7b');
  });

  it('shows the cache size from the manager', async () => {
    mocked.cacheBytes.mockResolvedValue(291 * 1024 * 1024);
    renderPage();
    expect(await screen.findByText('291 MB')).toBeTruthy();
  });
});
