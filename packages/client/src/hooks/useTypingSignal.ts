/**
 * useTypingSignal — emits typing start/stop callbacks with an inactivity
 * timeout, mirroring the chat's typing-indicator protocol.
 */

import { useCallback, useEffect, useRef } from "react";

export const TYPING_INACTIVITY_TIMEOUT_MS = 2_000;

interface TypingSignalOptions {
  onTypingStart?: () => void;
  onTypingStop?: () => void;
}

export const useTypingSignal = ({
  onTypingStart,
  onTypingStop,
}: TypingSignalOptions) => {
  // A ref, not state: the inactivity timeout reads it after the render that
  // scheduled it, and a state value captured then was always the old one,
  // so the stop after a single keystroke never went out
  const isTypingRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbacksRef = useRef({ onTypingStart, onTypingStop });
  callbacksRef.current = { onTypingStart, onTypingStop };

  const clearTypingTimeout = () => {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  };

  /** Call when a message is sent, or whenever typing has clearly ended. */
  const stopTyping = useCallback(() => {
    clearTypingTimeout();
    if (!isTypingRef.current) return;
    isTypingRef.current = false;
    callbacksRef.current.onTypingStop?.();
  }, []);

  /** Call on every input change with the current value. */
  const signalActivity = useCallback(
    (value: string) => {
      if (!value.trim()) {
        stopTyping();
        return;
      }
      if (!isTypingRef.current) {
        isTypingRef.current = true;
        callbacksRef.current.onTypingStart?.();
      }
      clearTypingTimeout();
      typingTimeoutRef.current = setTimeout(
        stopTyping,
        TYPING_INACTIVITY_TIMEOUT_MS,
      );
    },
    [stopTyping],
  );

  // Leaving mid-sentence still tells the room
  useEffect(() => stopTyping, [stopTyping]);

  return { signalActivity, stopTyping };
};
