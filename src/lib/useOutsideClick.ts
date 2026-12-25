"use client";

import { useEffect, useRef, type RefObject } from "react";
import { swallowNextMapClick } from "./mapClickGuard";

/*
 * Escape handling is a stack: the most recently opened layer (popover, sheet,
 * date picker, …) is the one that closes. AppShell registers the catch-all
 * handler (open place / review / placing modes) first, so it sits at the bottom.
 * Handlers closer to the event target (e.g. an input's onKeyDown) can claim
 * Escape with `e.preventDefault()`; the stack then leaves it alone.
 */
type EscapeHandler = (e: KeyboardEvent) => void;
const escapeStack: EscapeHandler[] = [];
let listening = false;

function onKeydown(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented || escapeStack.length === 0) return;
  escapeStack[escapeStack.length - 1](e);
}

export function useEscapeKey(handler: () => void, enabled = true) {
  const latest = useRef(handler);
  latest.current = handler;

  useEffect(() => {
    if (!enabled) return;
    const fn: EscapeHandler = (e) => {
      e.preventDefault();
      latest.current();
    };
    escapeStack.push(fn);
    if (!listening) {
      window.addEventListener("keydown", onKeydown);
      listening = true;
    }
    return () => {
      const i = escapeStack.indexOf(fn);
      if (i >= 0) escapeStack.splice(i, 1);
      if (escapeStack.length === 0 && listening) {
        window.removeEventListener("keydown", onKeydown);
        listening = false;
      }
    };
  }, [enabled]);
}

/**
 * Calls `onDismiss` on a pointer-down outside `ref` (mouse, pen or touch) and —
 * unless `escape` is false — on Escape. Only active while `enabled`.
 */
export function useOutsideClick<T extends HTMLElement>(
  ref: RefObject<T | null>,
  onDismiss: () => void,
  enabled = true,
  { escape = true }: { escape?: boolean } = {},
) {
  const latest = useRef(onDismiss);
  latest.current = onDismiss;

  useEffect(() => {
    if (!enabled) return;
    const onPointerDown = (e: PointerEvent) => {
      const el = ref.current;
      if (!el || el.contains(e.target as Node)) return;
      // Dismissing by pressing the map must not also act on the map.
      if (e.target instanceof Element && e.target.closest(".maplibregl-map")) swallowNextMapClick();
      latest.current();
    };
    // Capture phase: runs even if something downstream stops propagation.
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [enabled, ref]);

  useEscapeKey(onDismiss, enabled && escape);
}
