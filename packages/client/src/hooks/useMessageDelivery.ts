/**
 * useMessageDelivery - sends chat messages and notices the ones that never
 * arrive. The composer clears on send, so a message lost to a dropped
 * connection used to vanish without a trace. Each send now waits for the
 * server's ack, or for the message to come back in the room (a server too
 * old to ack). One refused, sent while offline, or unanswered within
 * MESSAGE_ACK_TIMEOUT_MS goes back to the composer to be sent again.
 */

import { useCallback, useRef } from "react";
import { SOCKET_EVENTS, type UserMessageAck } from "@ai-chat/ai-configs";
import { MESSAGE_ACK_TIMEOUT_MS } from "@/constants/chat";
import type { Message } from "@/types";

export const MESSAGE_NOT_SENT =
  "Message not sent: the connection dropped. It's back in the composer to send again.";

type EmitWithAck = (
  event: string,
  data: unknown,
  timeoutMs: number,
) => Promise<unknown>;

interface UseMessageDeliveryOptions {
  emitWithAck: EmitWithAck;
  usernameRef: React.MutableRefObject<string>;
  /** The message was not posted: hand it back to the composer. */
  onUndelivered: (content: string) => void;
  showToast: (message: string, type?: string) => void;
}

const isRefusal = (ack: unknown) =>
  (ack as UserMessageAck | null | undefined)?.ok === false;

export const useMessageDelivery = ({
  emitWithAck,
  usernameRef,
  onUndelivered,
  showToast,
}: UseMessageDeliveryOptions) => {
  // Contents of sends not yet confirmed, by send id
  const pendingRef = useRef(new Map<number, string>());
  const nextSendIdRef = useRef(0);

  const sendMessage = useCallback(
    (content: string, replyToMessageId?: string) => {
      const pending = pendingRef.current;
      nextSendIdRef.current += 1;
      const sendId = nextSendIdRef.current;
      pending.set(sendId, content);

      emitWithAck(
        SOCKET_EVENTS.USER_MESSAGE,
        { content, replyToMessageId },
        MESSAGE_ACK_TIMEOUT_MS,
      )
        .then((ack) => {
          // A refusal's reason arrives as an ERROR event, with its own toast
          if (pending.delete(sendId) && isRefusal(ack)) onUndelivered(content);
        })
        .catch(() => {
          // Already seen in the room, so it arrived
          if (!pending.delete(sendId)) return;
          onUndelivered(content);
          showToast(MESSAGE_NOT_SENT, "error");
        });
    },
    [emitWithAck, onUndelivered, showToast],
  );

  /** A message of the user's own came back from the room: it arrived. */
  const confirmDelivery = useCallback(
    ({ sender, senderType, content }: Message) => {
      if (senderType !== "user" || sender !== usernameRef.current) return;
      const pending = pendingRef.current;
      const match = [...pending].find(
        ([, pendingContent]) => pendingContent === content,
      );
      if (match) pending.delete(match[0]);
    },
    [usernameRef],
  );

  return { sendMessage, confirmDelivery };
};
