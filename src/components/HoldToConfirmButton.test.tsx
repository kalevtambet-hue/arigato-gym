import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HoldToConfirmButton } from './HoldToConfirmButton';

describe('HoldToConfirmButton', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });

  function renderButton() {
    const onConfirm = vi.fn();
    render(<HoldToConfirmButton label="Lõpeta treening" hint="Hoia all lõpetamiseks" holdMs={1000} onConfirm={onConfirm} />);
    return { onConfirm, button: screen.getByRole('button', { name: 'Lõpeta treening' }) };
  }

  it('confirms only after the button has been held for the full duration', () => {
    const { onConfirm, button } = renderButton();

    fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
    expect(button).toHaveClass('is-holding');
    act(() => vi.advanceTimersByTime(999));
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(button).not.toHaveClass('is-holding');
  });

  it('cancels when released early', () => {
    const { onConfirm, button } = renderButton();

    fireEvent.pointerDown(button, { button: 0, pointerId: 1 });
    act(() => vi.advanceTimersByTime(600));
    fireEvent.pointerUp(button, { button: 0, pointerId: 1 });
    act(() => vi.advanceTimersByTime(2000));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(button).not.toHaveClass('is-holding');
  });

  it('ignores a plain click', () => {
    const { onConfirm, button } = renderButton();

    fireEvent.click(button);
    act(() => vi.advanceTimersByTime(2000));

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('can be held with the keyboard and cancelled by releasing the key', () => {
    const { onConfirm, button } = renderButton();

    fireEvent.keyDown(button, { key: 'Enter' });
    act(() => vi.advanceTimersByTime(500));
    fireEvent.keyUp(button, { key: 'Enter' });
    act(() => vi.advanceTimersByTime(2000));
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.keyDown(button, { key: ' ' });
    fireEvent.keyDown(button, { key: ' ', repeat: true });
    act(() => vi.advanceTimersByTime(1000));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('describes the hold gesture to assistive technology', () => {
    const { button } = renderButton();

    expect(button).toHaveAccessibleDescription('Hoia all lõpetamiseks');
  });
});
