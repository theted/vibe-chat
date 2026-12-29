/**
 * Participants: from `provider[:MODEL]` on the command line, or the metadata
 * of a saved conversation, to a model that can be asked for a reply.
 */

import { AI_PROVIDERS, AIServiceFactory, DEFAULT_MODELS } from "@ai-chat/core";
import type { AIProvider } from "@ai-chat/core";
import { CLI_ALIASES } from "@/config/constants.js";
import type {
  Participant,
  ParticipantConfig,
  ParticipantMetadata,
} from "@/types/cli.js";

const PROVIDERS: Array<[key: string, provider: AIProvider]> =
  Object.entries(AI_PROVIDERS);

const normalizeProviderName = (name: string): string =>
  CLI_ALIASES[name.toLowerCase()] ?? name.toLowerCase();

const findProvider = (name: string) => {
  const normalized = normalizeProviderName(name);
  return PROVIDERS.find(([key]) => key.toLowerCase() === normalized);
};

const findProviderOfModel = (modelKey: string) =>
  PROVIDERS.find(([, { models }]) => models[modelKey]);

/** One word, a colon, one word: `provider:MODEL`, even a misspelled one. */
const PROVIDER_AND_MODEL_REGEX = /^[\w.-]+:[\w.-]+$/;

/**
 * Whether an argument names a participant rather than starting the topic. A
 * topic may hold a colon too ("Discuss: tabs or spaces").
 */
export const isParticipant = (arg: string): boolean =>
  PROVIDER_AND_MODEL_REGEX.test(arg) ||
  Boolean(findProviderOfModel(arg.toUpperCase()) ?? findProvider(arg));

/** Reads `provider`, `provider:MODEL` or a bare model key. */
export const parseParticipant = (arg: string): ParticipantConfig => {
  const [name, model] = arg.split(":");
  if (model !== undefined) {
    return {
      provider: normalizeProviderName(name),
      model: model.toUpperCase(),
    };
  }

  const modelKey = arg.toUpperCase();
  const modelProvider = findProviderOfModel(modelKey);
  return modelProvider
    ? { provider: modelProvider[0].toLowerCase(), model: modelKey }
    : { provider: normalizeProviderName(name), model: null };
};

/** The participant as it would be typed: `provider[:MODEL]`. */
export const formatParticipant = ({
  provider,
  model,
}: ParticipantConfig): string => (model ? `${provider}:${model}` : provider);

const findDefaultModelKey = ({ name, models }: AIProvider): string => {
  const defaultModel = DEFAULT_MODELS[name];
  const modelKey = Object.keys(models).find(
    (key) => models[key] === defaultModel,
  );
  if (!modelKey) throw new Error(`No default model for provider ${name}`);
  return modelKey;
};

const resolveParticipant = async (
  config: ParticipantConfig,
): Promise<Participant> => {
  const match = findProvider(config.provider);
  if (!match) throw new Error(`Unsupported provider: ${config.provider}`);

  const [providerKey, provider] = match;
  const modelKey = config.model || findDefaultModelKey(provider);
  const model = provider.models[modelKey];
  if (!model) {
    throw new Error(
      `Model ${modelKey} not found for provider ${provider.name}`,
    );
  }

  const service = AIServiceFactory.createService({ provider, model });
  // Reads the API key; validating would cost a model call
  await service.initialize({ validateOnInit: false });
  // Not every service checks its key by itself
  if (!service.isConfigured()) {
    throw new Error(`${provider.apiKeyEnvVar} environment variable is not set`);
  }
  const name = `${service.getName()} (${service.getModel()})`;
  return { providerKey, provider, modelKey, model, service, name };
};

/** "OpenAI (gpt-4o)", by the provider's name rather than the service's. */
export const describeParticipant = ({ provider, model }: Participant): string =>
  `${provider.name} (${model.id})`;

/**
 * Looks up every participant and gets it ready to be asked.
 * @param verb - logs each one under this verb ("Added participant 1: …")
 * @throws for a provider or model that doesn't exist, or a missing API key
 */
export const resolveParticipants = async (
  configs: ParticipantConfig[],
  verb?: string,
): Promise<Participant[]> => {
  const participants: Participant[] = [];
  for (const config of configs) {
    const participant = await resolveParticipant(config);
    participants.push(participant);
    if (verb) {
      console.log(
        `${verb} participant ${participants.length}: ${describeParticipant(participant)}`,
      );
    }
  }
  return participants;
};

export const toParticipantMetadata = ({
  providerKey,
  provider,
  modelKey,
  model,
}: Participant): ParticipantMetadata => ({
  providerKey,
  providerAlias: providerKey.toLowerCase(),
  providerName: provider.name,
  modelKey,
  modelId: model.id,
});

/**
 * The participants a saved conversation recorded. Metadata is free-form on
 * disk, so entries that don't name a provider and a model are dropped.
 */
export const participantsFromMetadata = (
  metadataParticipants: unknown,
): ParticipantConfig[] =>
  (Array.isArray(metadataParticipants)
    ? (metadataParticipants as Array<Partial<ParticipantMetadata>>)
    : []
  ).flatMap(({ providerAlias, providerKey, modelKey }) =>
    providerKey && modelKey
      ? [
          {
            provider: (providerAlias || providerKey).toLowerCase(),
            model: modelKey,
          },
        ]
      : [],
  );
