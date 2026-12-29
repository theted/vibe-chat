import {
  DEFAULT_MAX_TOKENS,
  DEFAULT_TEMPERATURE,
} from "@/config/aiProviders/constants.js";
import type { AIModel } from "@/types/index.js";

type ModelOverrides = Omit<AIModel, "id" | "temperature"> & {
  /**
   * `null` declares none, so none is sent. Some APIs reject the parameter or
   * any non-default value (see the comments in the provider files).
   */
  temperature?: number | null;
};

/**
 * One provider model entry: the shared token limit and temperature, unless
 * overridden.
 * @param id The model id exactly as the provider's API expects it.
 */
export const model = (
  id: string,
  { temperature = DEFAULT_TEMPERATURE, ...overrides }: ModelOverrides = {},
): AIModel => ({
  id,
  maxTokens: DEFAULT_MAX_TOKENS,
  // Omitted rather than undefined: services test for a declared value
  ...(temperature === null ? {} : { temperature }),
  ...overrides,
});
