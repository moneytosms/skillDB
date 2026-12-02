import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Ats, { toVaultTarget } from './Ats';

const RESUME = `Jane Doe
jane@example.com

Experience
Software Engineer, Acme 2020 - 2023
- Led migration of billing service, cut costs 30%

Education
BSc Computer Science, State University 2019

Skills
React, TypeScript`;

vi.mock('../lib/parse', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/parse')>();
  return {
    ...actual,
    parseResumeFile: vi.fn(async () => actual.parseText(RESUME)),
  };
});

afterEach(cleanup);

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
}

const renderAts = () =>
  render(
    <MemoryRouter initialEntries={['/ats']}>
      <Routes>
        <Route path="/ats" element={<Ats />} />
        <Route path="/profile" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Ats page', () => {
  it('shows the empty state before a resume is checked', () => {
    renderAts();
    expect(screen.getByRole('heading', { name: 'No resume checked yet' })).toBeTruthy();
  });

  it('links a missing phone number to the Vault field', async () => {
    renderAts();
    const file = new File(['resume'], 'cv.pdf', { type: 'application/pdf' });
    await userEvent.upload(screen.getByLabelText('Resume file'), file);

    const fix = await screen.findByRole('button', { name: 'Add phone number' });
    await userEvent.click(fix);

    expect(screen.getByTestId('location').textContent).toBe('/profile?section=personal&focus=personalInfo/phone');
  });
});

describe('toVaultTarget', () => {
  const exp = (id: string, bid: string, text: string) => ({ id, company: 'Acme', role: 'Engineer', startDate: '', endDate: '', current: false, bullets: [{ id: bid, text, skills: [] }] });
  const base = { personalInfo: {} as never, projects: [], education: [], skills: [], miscellaneous: [] };
  const parsed = { ...base, experience: [exp('p1', 'pb', 'Cut costs 30%.')] };
  const vault = { ...base, experience: [exp('v1', 'vb', 'cut costs 30%')] };

  it('maps parser ids onto matching Vault entries', () => {
    expect(toVaultTarget('experience/p1/bullets/pb', parsed, vault)).toBe('experience/v1/bullets/vb');
    expect(toVaultTarget('experience/p1', parsed, vault)).toBe('experience/v1');
    expect(toVaultTarget('personalInfo/phone', parsed, vault)).toBe('personalInfo/phone');
  });

  it('drops focus when nothing in the Vault matches', () => {
    expect(toVaultTarget('experience/p1', parsed, { ...vault, experience: [] })).toBeUndefined();
  });
});
