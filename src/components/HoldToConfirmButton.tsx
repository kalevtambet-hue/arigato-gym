import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { HOLD_TO_CONFIRM_MS } from './holdToConfirmConfig';

type HoldToConfirmButtonProps = {
  label: string;
  className?: string;
  onConfirm: () => void | Promise<void>;
  /** Short hint read by screen readers and shown while the button is idle. */
  hint?: string;
  holdMs?: number;
};

const ACTIVATION_KEYS = new Set(['Enter', ' ', 'Spacebar']);

/**
 * A button that only fires after being held down. A fill grows across the
 * button during the hold; letting go early cancels it. Works with touch,
 * mouse and the keyboard (hold Enter or Space).
 */
export function HoldToConfirmButton({
  label,
  className = 'secondary-button',
  onConfirm,
  hint = 'Hoia all kinnitamiseks',
  holdMs = HOLD_TO_CONFIRM_MS,
}: HoldToConfirmButtonProps) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onConfirmRef = useRef(onConfirm);
  const hintId = useId();

  useEffect(() => {
    onConfirmRef.current = onConfirm;
  }, [onConfirm]);

  useEffect(
    () => () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    },
    [],
  );

  function startHold() {
    if (timerRef.current) {
      return;
    }
    setHolding(true);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      void onConfirmRef.current();
    }, holdMs);
  }

  function cancelHold() {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!ACTIVATION_KEYS.has(event.key)) {
      return;
    }
    // Stop the browser from turning Enter/Space into an instant click.
    event.preventDefault();
    if (!event.repeat) {
      startHold();
    }
  }

  function handleKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (ACTIVATION_KEYS.has(event.key)) {
      event.preventDefault();
      cancelHold();
    }
  }

  return (
    <button
      type="button"
      className={`${className} hold-button${holding ? ' is-holding' : ''}`}
      style={{ '--hold-ms': `${holdMs}ms` } as CSSProperties}
      aria-label={label}
      aria-describedby={hintId}
      onPointerDown={(event) => {
        if (event.button > 0) {
          return;
        }
        event.currentTarget.setPointerCapture?.(event.pointerId);
        startHold();
      }}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onLostPointerCapture={cancelHold}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={cancelHold}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span className="hold-button-fill" aria-hidden="true" />
      <span className="hold-button-label" aria-hidden="true">{label}</span>
      <span id={hintId} className="hold-button-hint" aria-hidden="true">
        {holding ? 'Hoia…' : hint}
      </span>
    </button>
  );
}
