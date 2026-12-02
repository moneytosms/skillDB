import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { JdAnalysis } from './JdAnalysis';

afterEach(cleanup);

describe('JdAnalysis', () => {
  it('renders nothing for an empty jd', () => {
    const { container } = render(<JdAnalysis jd="   " />);
    expect(container.innerHTML).toBe('');
  });

  it('renders level, years and red flags', () => {
    render(<JdAnalysis jd={'Junior Engineer\n5+ years of experience.\nWe want a rockstar.'} />);
    expect(screen.getByText('Junior')).toBeTruthy();
    expect(screen.getByText('5+ years asked')).toBeTruthy();
    expect(screen.getByText('Buzzword title')).toBeTruthy();
    expect(screen.getByText('Experience mismatch')).toBeTruthy();
  });

  it('renders required chips from the requirements section', () => {
    render(<JdAnalysis jd={'Engineer\nRequirements:\n- Go\n- Kubernetes'} />);
    expect(screen.getByText('Required')).toBeTruthy();
    expect(screen.getByText('go')).toBeTruthy();
  });
});
