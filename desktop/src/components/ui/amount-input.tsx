import * as React from "react";
import { Input } from "@/components/ui/input";
import {
  countSignificantCharsBefore,
  findCaretPositionForSignificantCount,
  formatAmountInput,
  sanitizeRawAmount,
} from "@/lib/format";
import { cn } from "@/lib/utils";

export interface AmountInputProps
  extends Omit<
    React.ComponentProps<typeof Input>,
    "type" | "value" | "onChange" | "inputMode"
  > {
  /** Raw numeric string (e.g. "15000000" or "1234.56"). */
  value: string;
  /** Emits the sanitized raw numeric string on every change. */
  onValueChange: (rawValue: string) => void;
  /** Maximum decimal digits allowed (defaults to 6). */
  maxDecimals?: number;
}

/**
 * Numeric amount input that formats values with `,` thousand separators while
 * typing and preserves caret position during mid-string edits and deletions.
 */
export function AmountInput({
  value,
  onValueChange,
  maxDecimals = 6,
  className,
  onKeyDown,
  ...props
}: AmountInputProps) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const pendingCaretRef = React.useRef<number | null>(null);

  const sanitizedValue = sanitizeRawAmount(value, maxDecimals);
  const displayValue = formatAmountInput(sanitizedValue);

  React.useLayoutEffect(() => {
    const el = inputRef.current;
    if (el && pendingCaretRef.current !== null) {
      const nextPos = Math.min(pendingCaretRef.current, displayValue.length);
      el.setSelectionRange(nextPos, nextPos);
      pendingCaretRef.current = null;
    }
  }, [displayValue]);

  function applyNextDisplay(nextDisplay: string, nextCaretInDisplay: number) {
    let sigBefore = countSignificantCharsBefore(
      nextDisplay,
      nextCaretInDisplay
    );
    const nextRaw = sanitizeRawAmount(nextDisplay, maxDecimals);
    if (
      nextDisplay.trim().startsWith(".") &&
      nextRaw.startsWith("0.") &&
      sigBefore > 0
    ) {
      sigBefore += 1;
    }
    const nextFormatted = formatAmountInput(nextRaw);
    pendingCaretRef.current = findCaretPositionForSignificantCount(
      nextFormatted,
      sigBefore
    );
    onValueChange(nextRaw);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const el = e.target;
    const caret = el.selectionStart ?? el.value.length;
    applyNextDisplay(el.value, caret);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;

    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start === null || end === null || start !== end) return;

    // Backspace immediately after a thousand separator deletes the preceding digit.
    if (e.key === "Backspace" && start >= 2 && displayValue[start - 1] === ",") {
      e.preventDefault();
      const nextDisplay =
        displayValue.slice(0, start - 2) + displayValue.slice(start);
      applyNextDisplay(nextDisplay, start - 2);
      return;
    }

    // Delete immediately before a thousand separator deletes the following digit.
    if (
      e.key === "Delete" &&
      start < displayValue.length - 1 &&
      displayValue[start] === ","
    ) {
      e.preventDefault();
      const nextDisplay =
        displayValue.slice(0, start) + displayValue.slice(start + 2);
      applyNextDisplay(nextDisplay, start);
    }
  }

  return (
    <Input
      ref={inputRef}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      spellCheck={false}
      value={displayValue}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      className={cn("font-mono tabular-nums", className)}
      {...props}
    />
  );
}
