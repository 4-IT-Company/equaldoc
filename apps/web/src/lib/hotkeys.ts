"use client";

import { useEffect } from "react";

export interface ReviewHotkeyHandlers {
  /** Alt+Shift+A — Approve / verify active review item */
  onApprove?: () => void;
  /** Alt+Shift+E — Focus LaTeX / alt-text editor */
  onFocusEditor?: () => void;
  /** Alt+Shift+N — Move to next review item */
  onNextItem?: () => void;
  /** Alt+Shift+P — Move to previous review item */
  onPrevItem?: () => void;
}

export interface UseReviewHotkeysOptions {
  /** WCAG 2.1.4 compliance: allow users to turn off shortcuts completely */
  enabled?: boolean;
}

/**
 * Modifier-based keyboard shortcut hook compliant with WCAG 2.1.4
 * (Character Key Shortcuts) and SSOT ADR-004.
 *
 * Uses Alt+Shift+<Key> exclusively so screen readers and single-key
 * navigation are never hijacked.
 */
export function useReviewHotkeys(
  handlers: ReviewHotkeyHandlers,
  options: UseReviewHotkeysOptions = {}
): void {
  const { enabled = true } = options;
  const { onApprove, onFocusEditor, onNextItem, onPrevItem } = handlers;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) {
        return;
      }

      const key = event.key.toLowerCase();

      switch (key) {
        case "a":
          if (onApprove) {
            event.preventDefault();
            onApprove();
          }
          break;
        case "e":
          if (onFocusEditor) {
            event.preventDefault();
            onFocusEditor();
          }
          break;
        case "n":
          if (onNextItem) {
            event.preventDefault();
            onNextItem();
          }
          break;
        case "p":
          if (onPrevItem) {
            event.preventDefault();
            onPrevItem();
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, onApprove, onFocusEditor, onNextItem, onPrevItem]);
}
