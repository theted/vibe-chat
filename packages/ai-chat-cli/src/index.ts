/**
 * AI Chat - Main Entry Point
 *
 * Runs conversations between AI models in the terminal.
 */

// First, because other modules read the environment while they load
import "dotenv/config";
import { continueConversation } from "./commands/continueConversation.js";
import { startConversation } from "./commands/startConversation.js";
import { statsTracker } from "./services/StatsTracker.js";
import { parseArgs } from "./utils/argParser.js";

const main = async (): Promise<void> => {
  const args = parseArgs();
  if (!args) return;

  await (args.command === "continue"
    ? continueConversation(args)
    : startConversation(args));
  await statsTracker.close();
};

main().catch(console.error);
