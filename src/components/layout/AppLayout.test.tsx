import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppLayout } from './AppLayout';

beforeAll(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  // cmdk needs these in jsdom
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => {};
});

const renderApp = () =>
  render(
    <MemoryRouter>
      <AppLayout>
        <Routes>
          <Route path="/" element={<p>home page</p>} />
          <Route path="/profile" element={<p>vault page</p>} />
        </Routes>
      </AppLayout>
    </MemoryRouter>,
  );

afterEach(cleanup);

describe('AppLayout shortcuts', () => {
  it('Ctrl+K opens palette and navigates', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.keyboard('{Control>}k{/Control}');
    await user.click(await screen.findByRole('option', { name: /Vault/ }));
    expect(screen.getByText('vault page')).toBeTruthy();
  });

  it('? opens the cheat sheet and g v navigates', async () => {
    const user = userEvent.setup();
    renderApp();
    await user.keyboard('?');
    expect(await screen.findByText('Keyboard shortcuts')).toBeTruthy();
    await user.keyboard('{Escape}gv');
    expect(screen.getByText('vault page')).toBeTruthy();
  });

  it('ignores shortcuts while typing', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <AppLayout><input aria-label="field" /></AppLayout>
      </MemoryRouter>,
    );
    await user.click(screen.getByLabelText('field'));
    await user.keyboard('?');
    expect(screen.queryByText('Keyboard shortcuts')).toBeNull();
  });
});
