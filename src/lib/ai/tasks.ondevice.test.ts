import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES, emptyApiKeys, useStore } from '../../store/useStore';
import { isTaskEnabled } from '../ondevice/models';
import { runTask } from './tasks';

vi.mock('../ondevice/models', async (orig) => ({ ...(await orig<typeof import('../ondevice/models')>()), isTaskEnabled: vi.fn(() => false) }));

const ondevice = { provider: 'ondevice' as const, model: 'bonsai-1.7b' };

beforeEach(() => {
  vi.mocked(isTaskEnabled).mockReturnValue(false);
  useStore.setState({
    apiKeys: emptyApiKeys(),
    preferences: { ...DEFAULT_PREFERENCES, aiProvider: 'ondevice', aiModel: 'bonsai-1.7b', routes: { chat: { models: [ondevice] } } },
  });
});

describe('runTask with an on-device route', () => {
  it('runs the on-device model once, with an empty key, when its eval passed for the task', async () => {
    vi.mocked(isTaskEnabled).mockImplementation((id, task) => id === 'bonsai-1.7b' && task === 'chat');
    const call = vi.fn().mockResolvedValue('ok');
    expect(await runTask('chat', call)).toBe('ok');
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith(expect.objectContaining({ provider: 'ondevice', model: 'bonsai-1.7b', apiKey: '' }));
  });

  it('refuses to run the on-device model when its eval has not passed for the task', async () => {
    const call = vi.fn().mockResolvedValue('ok');
    await expect(runTask('chat', call)).rejects.toThrow('No model set');
    expect(call).not.toHaveBeenCalled();
  });
});
