import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CoachUIMessage } from '../../lib/ai/coachTools';
import { ChatMessage } from './ChatMessage';

afterEach(cleanup);

const assistant = (parts: unknown[]) => ({ id: 'a1', role: 'assistant', parts }) as unknown as CoachUIMessage;

function renderAssistant(message: CoachUIMessage) {
  return render(<ChatMessage message={message} isLast busy={false} onRegenerate={vi.fn()} onEditResend={vi.fn()} onBranch={vi.fn()} onToolDecide={vi.fn()} />);
}

describe('ChatMessage', () => {
  it('does not render reasoning parts', () => {
    renderAssistant(
      assistant([
        { type: 'reasoning', text: 'secret plan' },
        { type: 'text', text: 'Answer' },
      ]),
    );
    expect(screen.queryByText('secret plan')).toBeNull();
    expect(screen.queryByText('Reasoning')).toBeNull();
    expect(screen.getByText('Answer')).toBeTruthy();
  });

  it('shows only the answer when the text contains a think block', () => {
    const { container } = renderAssistant(assistant([{ type: 'text', text: '<think>x</think>Answer' }]));
    expect(container.textContent).toContain('Answer');
    expect(container.textContent).not.toContain('<think>');
    expect(container.textContent).not.toContain('x</think>');
  });

  it('renders nothing for an unclosed think block', () => {
    const { container } = renderAssistant(assistant([{ type: 'text', text: '<think>still reasoning' }]));
    expect(container.textContent).toBe('');
  });
});
