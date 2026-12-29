/**
 * Old names for helpers that live elsewhere now, kept until the last imports
 * have moved. Add nothing here.
 */

import { parseBooleanFlag } from "@ai-chat/ai-configs";

export {
  normalizeAliasKey as normalizeAlias,
  toMentionHandle as toMentionAlias,
} from "@ai-chat/ai-configs";
export { parseMentions } from "@/utils/orchestrator/mentionUtils.js";

export const parseBooleanEnvFlag = (value?: string | null): boolean =>
  parseBooleanFlag(value);

export const getEnvFlag = (name: string): string | undefined =>
  process.env[name];
