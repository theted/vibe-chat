import type { Message } from "@/types/index.js";
import type { OrchestratorAIService } from "@/utils/orchestrator/aiLookup.js";

/** Print the whole prompt an AI is about to get (verbose mode only). */
export const logAIContext = (
  aiService: OrchestratorAIService,
  messages: Message[],
  verboseContextLogging: boolean,
): void => {
  if (!verboseContextLogging) return;

  const provider = aiService.config?.providerKey || "unknown";
  const model =
    aiService.config?.modelKey || aiService.service?.getModel?.() || "unknown";
  console.log(
    `📝 [Verbose] Prompt for ${aiService.name} (${provider}:${model})`,
  );
  messages.forEach(({ role, content }, index) => {
    console.log(`   ${index + 1}. ${role}`);
    for (const line of (content || "<empty>").split("\n")) {
      console.log(`      ${line}`);
    }
  });
  console.log("📝 [Verbose] End prompt\n");
};
