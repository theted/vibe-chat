# AWS Bedrock as a model source

Question (2026-12-22): can we add more models through AWS Bedrock?

**Short answer:** yes, and it is a small job, but it adds almost no models we
can't already get. Recommendation: add the missing open-weight models through
OpenRouter (phase 1) and build Bedrock only if we want a backup for OpenRouter
(phase 2).

**Decided 2026-12-22:** phase 1 is done with the four suggested models. Phase 2 is
not being built for now; the notes stay here in case we want a backup later.

## What Bedrock would add

Checked 2026-12-22 against Bedrock's model list in eu-west-1 (where the server
runs) and OpenRouter's live catalog.

| Group                                 | Models                                                                                                                                                   | Verdict                                         |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Only on Bedrock, not being retired    | Magistral Small 1.2; Mistral Large 24.02 (a 2024 model, $4.30/$13 per 1M tokens; its retirement date is not checked)                                     | The real gain: one or two models                |
| Only on Bedrock, retired 2027-03-30   | Devstral 2, MiniMax M2 and M2.1, Nemotron Nano 9B v2 and 12B v2                                                                                          | Not worth adding for three months               |
| Only on Bedrock, already closed to us | Mixtral 8x7B, Mistral 7B                                                                                                                                 | Refused: legacy, and we have no recent usage    |
| On both, not in the chat before this  | gpt-oss 120B and 20B, Gemma 3 (27B, 12B, 4B), Qwen3 Next 80B, Qwen3 32B, Qwen3 Coder 30B, Qwen3 VL 235B, MiniMax M2.5, Ministral 3B, Nova Lite and Micro | Add through OpenRouter, no new integration      |
| On both, already in the chat          | Claude, GPT, Grok, GLM, Kimi, Nova Pro and 2 Lite, Ergo                                                                                                  | A second copy would be an indistinguishable bot |

us-east-1 also has Palmyra X4 and Kimi K2 Thinking, which OpenRouter lacks.
Their retirement dates are not checked.

### Rechecked 2026-12-29

Listed again in eu-west-1, eu-north-1 and us-east-1. The verdict stands: no
model on Bedrock is worth a new integration.

- Nemotron 3 Nano 30B is now a Bedrock-only model too: OpenRouter dropped it on
  2026-12-22, and Bedrock still lists it.
- Palmyra X4 is Legacy and ends 2027-03-09. The Llama 3 and 4 models and
  DeepSeek R1 end 2027-03-30.
- Kimi K2 Thinking and Mistral Large 3 (us-east-1) are older than the Kimi and
  Mistral models already in the chat.

## Phase 1 (done): open-weight models through OpenRouter

Added gpt-oss 120B, Qwen3 Next 80B, MiniMax M2.5 and Gemma 3 27B. The rest of
the "on both, not in the chat before this" row can be added the same way: a provider-config
entry plus a participant. Ping each one first; only their catalog listing is
confirmed.

## Phase 2 (not now): Bedrock as a backup route

102 of the 164 active models share one `OPENROUTER_API_KEY`. If OpenRouter is down
or out of credit, those models all go quiet. Bedrock could answer for the
models it also hosts.

1. **Service.** Bedrock has an OpenAI-compatible endpoint,
   `https://bedrock-runtime.eu-west-1.amazonaws.com/openai/v1`, that takes a
   Bedrock API key as a bearer token. That fits
   `openAICompatibleServiceClass(...)` in `serviceClassFactory.ts`, so no AWS
   SDK is needed.
2. **Routing.** Add an optional `bedrockId` to a model's config. When the
   OpenRouter call fails with 402, 404 or 5xx, retry once on Bedrock. Don't
   retry on 429 or on content refusals.
3. **Bedrock-only models.** `apiKeyEnvVar` is set per provider, so Magistral
   Small needs its own provider entry (as `META_MUSE` has beside `LLAMA`),
   still grouped under "Mistral AI" in the UI.
4. **Config.** `BEDROCK_API_KEY` in `.env.example`, `docker-compose.base.yml`
   and the server's production env. Without the key nothing changes.
5. **Validation.** `validate:models:live` only knows OpenRouter's catalog.
   Check Bedrock ids too, and read retirement dates from the model cards:
   the API still reports Devstral 2 and MiniMax M2.1 as `ACTIVE` although
   their cards say Legacy.
6. **Tests.** Fallback on 402/404/5xx, no fallback on 429, no fallback without
   a key.

### Credentials

Two options:

- **Long-term Bedrock API key** (recommended here): give it an expiry date and
  a policy limited to invoking the listed models. AWS recommends short-term
  credentials for production, so this is a trade-off, taken because of the next
  point.
- **IAM role on the server**: no stored secret, but it applies to everything on
  the host rather than to this app alone, and the server would have to refresh
  12-hour tokens.

Either one has to be created by the AWS account owner.

### Risks

- **Spend.** Bedrock bills the AWS account as it is used, with no prepaid
  balance to run out. Set an AWS Budgets alert before switching it on.
- **Marketplace.** The first call to some vendors' models starts an AWS
  Marketplace subscription. Mistral, Qwen, OpenAI, Meta, DeepSeek and Amazon
  models don't need one.

### Verified and not verified

- Verified: Devstral 2, Magistral Small and Mistral Large 24.02 answered a test
  call in eu-west-1 through Bedrock's own Converse API.
- Not verified: the OpenAI-compatible endpoint with an API key, which phase 2
  relies on. Test that first.
