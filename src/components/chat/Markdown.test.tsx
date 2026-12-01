import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Markdown } from './Markdown';

afterEach(cleanup);

describe('Markdown', () => {
  it('renders raw html from the model as text, not elements', () => {
    const { container } = render(<Markdown>{'Look <img src=x onerror=alert(1)> and <script>alert(1)</script> here'}</Markdown>);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(container.textContent).toContain('<script>');
  });

  it('drops javascript: hrefs and opens links in a new tab', () => {
    const { container } = render(<Markdown>{'[bad](javascript:alert(1)) [good](https://example.com)'}</Markdown>);
    for (const a of container.querySelectorAll('a')) {
      expect(a.getAttribute('href') ?? '').not.toMatch(/^javascript:/i);
    }
    const good = screen.getByRole('link', { name: 'good' });
    expect(good.getAttribute('target')).toBe('_blank');
    expect(good.getAttribute('rel')).toBe('noreferrer noopener');
  });

  it('renders code blocks with a copy button', () => {
    const { container } = render(<Markdown>{'```\nconst a = 1;\n```'}</Markdown>);
    expect(container.querySelector('pre')?.textContent).toContain('const a = 1;');
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeTruthy();
  });
});
