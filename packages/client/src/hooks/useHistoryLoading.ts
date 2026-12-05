/**
 * useHistoryLoading - whether the transcript on screen is still waiting for
 * its room's history. Until it arrives an empty transcript shows a spinner,
 * not "Nothing said yet.", which would be a guess.
 *
 * Socket handlers clear it when the history lands; switching rooms sets it.
 */

import { useEffect, useState } from "react";
import { HISTORY_LOADING_TIMEOUT_MS } from "@/constants/chat";

export const useHistoryLoading = (isConnected: boolean) => {
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);

  // Only counted while connected: offline, the history can't come yet and
  // the header already says the app is (re)connecting
  useEffect(() => {
    if (!isHistoryLoading || !isConnected) return;
    const timer = setTimeout(
      () => setIsHistoryLoading(false),
      HISTORY_LOADING_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [isConnected, isHistoryLoading]);

  return { isHistoryLoading, setIsHistoryLoading };
};
