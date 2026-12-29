/**
 * PromptViewerModal - /debug: the prompt behind the room's latest AI reply,
 * message by message as the model's service received it, with the reply it
 * produced.
 */

import type { WirePromptRecord } from "@ai-chat/ai-configs";
import { MODAL_TITLE_CLASSES } from "@/constants/modalStyles";
import { formatMessageTime } from "@/utils/formatters";
import CloseButton from "./CloseButton";
import Modal from "./Modal";
import PromptMessageBlock from "./PromptMessageBlock";
import { useCopyFeedback } from "./useCopyFeedback";

const JSON_INDENT = 2;

interface PromptViewerModalProps {
  prompt: WirePromptRecord | null;
  isOpen: boolean;
  isVisible: boolean;
  onClose: () => void;
}

const PromptViewerModal = ({
  prompt,
  isOpen,
  isVisible,
  onClose,
}: PromptViewerModalProps) => {
  const { copyState, copy } = useCopyFeedback();

  if (!prompt) return null;

  const details = [
    prompt.modelId,
    formatMessageTime(prompt.createdAt),
    `${prompt.messages.length} messages`,
  ].filter(Boolean);

  return (
    <Modal
      isOpen={isOpen}
      isVisible={isVisible}
      onClose={onClose}
      label={`Prompt behind ${prompt.aiName}'s reply`}
      backdropLabel="Close prompt"
      className="flex max-h-[85vh] max-w-3xl flex-col"
    >
      <header className="flex items-start gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 className={MODAL_TITLE_CLASSES}>
            Prompt behind {prompt.aiName}&apos;s reply
          </h2>
          <p className="truncate pt-0.5 text-xs text-faint">
            {details.join(" · ")}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            copy(JSON.stringify(prompt.messages, null, JSON_INDENT))
          }
          className="h-8 shrink-0 rounded-lg border border-line px-3 text-xs font-medium text-muted transition-colors hover:bg-raised hover:text-fg"
        >
          {copyState === "copied" ? "Copied" : "Copy JSON"}
        </button>
        <CloseButton label="Close prompt" onClick={onClose} />
      </header>

      <div className="thin-scrollbar min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <section aria-label="Reply">
          <h3 className="pb-1.5 text-xs font-semibold text-muted">Reply</h3>
          <p className="whitespace-pre-wrap break-words rounded-lg bg-raised px-3 py-2 text-sm text-fg">
            {prompt.reply}
          </p>
        </section>
        <section aria-label="Prompt messages" className="pt-4">
          <h3 className="pb-1.5 text-xs font-semibold text-muted">
            Prompt, oldest first
          </h3>
          <ol className="space-y-2">
            {prompt.messages.map((message, index) => (
              <PromptMessageBlock
                // The prompt is a fixed snapshot, so position is its identity
                key={index}
                message={message}
                index={index}
              />
            ))}
          </ol>
        </section>
      </div>
    </Modal>
  );
};

export default PromptViewerModal;
