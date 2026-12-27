/**
 * useChatTip - the one-time explanation of @Chat (issue #313). Once dismissed,
 * or once the person has mentioned @Chat themselves, it is not shown again.
 */

import { useCallback, useState } from "react";
import { STORAGE_KEYS } from "@/constants/storage";
import { getStorageItem, setStorageItem } from "@/utils/storage";

const MENTIONS_CHAT = /(?<![\w./%+=-])@chat(?![\w-])/i;

export const useChatTip = () => {
  const [isDismissed, setIsDismissed] = useState(
    () => getStorageItem(STORAGE_KEYS.CHAT_TIP_DISMISSED) !== null,
  );

  const dismiss = useCallback(() => {
    // Hidden for this visit even when storage refuses the write
    setStorageItem(STORAGE_KEYS.CHAT_TIP_DISMISSED, "true");
    setIsDismissed(true);
  }, []);

  /** Someone who already mentions @Chat doesn't need it explained. */
  const noticeMessage = useCallback(
    (content: string) => {
      if (MENTIONS_CHAT.test(content)) dismiss();
    },
    [dismiss],
  );

  return { isDismissed, dismiss, noticeMessage };
};
