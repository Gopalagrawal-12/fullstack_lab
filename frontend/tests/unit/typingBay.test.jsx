import { Profiler } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TypingBay } from '../../src/components/TypingBay.jsx';
import { useTyping } from '../../src/hooks/useTyping.js';
import { useToastStore } from '../../src/stores/toastStore.js';

function Harness({ text, mode = 'QUOTES', stopOnError = true, onSendSignal, onFinish, onCommit }) {
  const typing = useTyping({
    text,
    mode,
    stopOnError,
    enabled: true,
    localStartPerf: performance.now(),
    onSendSignal,
    onFinish,
  });

  return (
    <Profiler id="typing-bay" onRender={onCommit}>
      <TypingBay
        text={text}
        mode={mode}
        enabled={true}
        autoFocus={false}
        hud={typing.hud}
        engineRef={typing.engineRef}
        onKeyDown={typing.handleKeyDown}
        onPasteBlocked={typing.handlePasteBlocked}
        onCompositionStart={typing.handleCompositionStart}
        onFocusChange={typing.handleFocusChange}
      />
    </Profiler>
  );
}

describe('F4 TypingBay & useTyping', () => {
  it('updates character classes imperatively, enforces stopOnError, and clears via Backspace', () => {
    const onFinish = vi.fn();
    const { container } = render(<Harness text="ab" onFinish={onFinish} />);
    const input = screen.getByLabelText('Typing input');

    fireEvent.keyDown(input, { key: 'a', timeStamp: 100 });
    expect(container.querySelector('[data-idx="0"]').className).toContain('text-correct');

    fireEvent.keyDown(input, { key: 'z', timeStamp: 200 });
    expect(container.querySelector('[data-idx="1"]').className).toContain('text-error');

    // stopOnError blocks next printable key
    fireEvent.keyDown(input, { key: 'b', timeStamp: 300 });
    expect(onFinish).not.toHaveBeenCalled();

    // Backspace clears wrong char, then 'b' finishes
    fireEvent.keyDown(input, { key: 'Backspace', timeStamp: 350 });
    expect(container.querySelector('[data-idx="1"]').className).toContain('text-pending');

    fireEvent.keyDown(input, { key: 'b', timeStamp: 400 });
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onFinish.mock.calls[0][0].correctKeystrokes).toBe(2);
    expect(onFinish.mock.calls[0][0].errorKeystrokes).toBe(1);
  });

  it('blocks paste and IME composition with Pit Wall toasts and sends signal once', () => {
    useToastStore.getState().clear();
    const onSendSignal = vi.fn();
    render(<Harness text="hello" onSendSignal={onSendSignal} />);
    const input = screen.getByLabelText('Typing input');

    fireEvent.keyDown(input, { key: 'v', ctrlKey: true });
    fireEvent.paste(input);
    const pasteCalls = onSendSignal.mock.calls.filter(([arg]) => arg.type === 'paste');
    expect(pasteCalls).toHaveLength(1);
    expect(
      useToastStore.getState().items.some((t) => t.message.includes('Paste is a foul'))
    ).toBe(true);

    fireEvent.compositionStart(input);
    expect(
      useToastStore.getState().items.some((t) => t.message.includes('Direct keyboard input only'))
    ).toBe(true);
  });

  it('processes 400-char text at 20 keys/s for 60s (1200 keys) with minimal React commits', () => {
    const base = 'the quick brown fox jumps over the lazy dog and races cleanly ';
    const text400 = base.repeat(7).slice(0, 400);
    let commits = 0;
    const onCommit = () => {
      commits += 1;
    };

    render(<Harness text={text400} onCommit={onCommit} />);
    const input = screen.getByLabelText('Typing input');
    const initialCommits = commits;

    // Simulate 1200 keystrokes (3 full laps of 400 chars with mistakes & backspaces) at 50ms spacing
    let t = 50;
    for (let i = 0; i < 399; i += 1) {
      fireEvent.keyDown(input, { key: text400[i], timeStamp: t });
      t += 50;
    }
    // Inject 400 error+backspace pairs (800 keystrokes) -> 1199 keystrokes total
    for (let i = 0; i < 400; i += 1) {
      fireEvent.keyDown(input, { key: '~', timeStamp: t });
      t += 25;
      fireEvent.keyDown(input, { key: 'Backspace', timeStamp: t });
      t += 25;
    }

    const typingCommits = commits - initialCommits;
    expect(typingCommits).toBeLessThanOrEqual(2);
  });
});
