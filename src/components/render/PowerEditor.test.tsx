import { cleanup, render } from '@testing-library/react';
import { EditorView } from 'codemirror';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PowerEditor from './PowerEditor';

afterEach(cleanup);

const src = '#set page()\n#let x = oops\nhello';

const viewOf = (container: HTMLElement) => EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!;

describe('PowerEditor', () => {
  it('renders the value in the editor', () => {
    const { container } = render(<PowerEditor value={src} onChange={() => {}} diagnostics={[]} />);
    expect(container.querySelector('.cm-content')?.textContent).toContain('#let x = oops');
  });

  it('calls onChange with the new text on edit', () => {
    const onChange = vi.fn();
    const { container } = render(<PowerEditor value="abc" onChange={onChange} diagnostics={[]} />);
    const view = viewOf(container);
    view.dispatch({ changes: { from: 3, insert: 'd' } });
    expect(onChange).toHaveBeenCalledWith('abcd');
  });

  it('does not call onChange when the value prop changes', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(<PowerEditor value="abc" onChange={onChange} diagnostics={[]} />);
    rerender(<PowerEditor value="xyz" onChange={onChange} diagnostics={[]} />);
    expect(viewOf(container).state.doc.toString()).toBe('xyz');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('marks the diagnostic line as an error', () => {
    const { container } = render(
      <PowerEditor value={src} onChange={() => {}} diagnostics={[{ message: 'unknown variable', severity: 'error', line: 2 }]} />,
    );
    const mark = container.querySelector('.cm-lintRange-error');
    expect(mark?.textContent).toBe('#let x = oops');
  });
});
