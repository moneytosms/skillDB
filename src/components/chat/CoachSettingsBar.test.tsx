import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoachSettingsBar } from './CoachSettingsBar';
import { DEFAULT_SETTINGS, type CoachSettings } from '../../lib/chat/coachMode';
import type { Project } from '../../store/useStore';

const projects: Project[] = [
  {
    id: 'p1',
    name: 'Payments API',
    description: 'Ledger service',
    technologies: ['Go'],
  },
  { id: 'p2', name: 'Search', description: 'Index', technologies: ['Rust'] },
];

afterEach(cleanup);

describe('CoachSettingsBar', () => {
  it('renders only the intensity control when not defending', () => {
    render(<CoachSettingsBar settings={DEFAULT_SETTINGS} onChange={vi.fn()} projects={projects} defend={false} />);
    expect(screen.getByRole('radiogroup', { name: 'Intensity' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(screen.queryByRole('radiogroup', { name: 'Question style' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Focus' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Project' })).toBeNull();
  });

  it('shows style, focus and project controls when defending', () => {
    render(<CoachSettingsBar settings={DEFAULT_SETTINGS} onChange={vi.fn()} projects={projects} defend />);
    expect(screen.getByRole('radiogroup', { name: 'Question style' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Focus' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Project' })).toBeTruthy();
  });

  it('calls onChange with the new intensity', () => {
    const onChange = vi.fn();
    render(<CoachSettingsBar settings={DEFAULT_SETTINGS} onChange={onChange} projects={projects} defend={false} />);
    const grill = screen.getByRole('radio', { name: 'Grill' });
    expect(grill.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(grill);
    expect(onChange).toHaveBeenCalledWith({
      ...DEFAULT_SETTINGS,
      intensity: 'grill',
    });
  });

  it('toggles focus chips with aria-pressed', () => {
    const onChange = vi.fn();
    const { rerender } = render(<CoachSettingsBar settings={DEFAULT_SETTINGS} onChange={onChange} projects={projects} defend />);
    fireEvent.click(screen.getByRole('button', { name: 'Testing' }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_SETTINGS,
      focus: ['testing'],
    });

    const withFocus: CoachSettings = {
      ...DEFAULT_SETTINGS,
      focus: ['testing', 'scale'],
    };
    rerender(<CoachSettingsBar settings={withFocus} onChange={onChange} projects={projects} defend />);
    expect(screen.getByRole('button', { name: 'Testing' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Testing' }));
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_SETTINGS,
      focus: ['scale'],
    });
  });

  it('maps the all-projects option to undefined and a project id otherwise', () => {
    const onChange = vi.fn();
    render(<CoachSettingsBar settings={{ ...DEFAULT_SETTINGS, projectId: 'p1' }} onChange={onChange} projects={projects} defend />);
    const select = screen.getByRole('combobox', {
      name: 'Project',
    }) as HTMLSelectElement;
    expect(select.value).toBe('p1');

    fireEvent.change(select, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_SETTINGS,
      projectId: undefined,
    });

    fireEvent.change(select, { target: { value: 'p2' } });
    expect(onChange).toHaveBeenLastCalledWith({
      ...DEFAULT_SETTINGS,
      projectId: 'p2',
    });
  });

  it('shows a note instead of the project select when there are no projects', () => {
    render(<CoachSettingsBar settings={DEFAULT_SETTINGS} onChange={vi.fn()} projects={[]} defend />);
    expect(screen.queryByRole('combobox', { name: 'Project' })).toBeNull();
    expect(screen.getByText('Add projects in your vault to defend them.')).toBeTruthy();
  });
});
