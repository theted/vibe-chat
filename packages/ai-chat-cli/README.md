# AI Chat CLI

Command-line interface for multi-AI conversations. Enables scripted/headless conversations between different AI models.

## Installation

From the root of the monorepo:

```bash
bun install
bun run build:cli
```

## Usage

```bash
bun run cli [provider[:MODEL]] ... [topic] [maxTurns]
```

`bun run cli --help` lists every provider and model. A bare model name (`GPT6_LUNA`) works too. A conversation lasts 10 turns unless the last argument says otherwise (1-100); every turn is a paid model call.

### Two models: a conversation

Two participants take turns, in order:

```bash
bun run cli openai anthropic "Discuss the future of AI"

# With models, and a length
bun run cli grok:GROK_4_7 gemini "Nature of consciousness?" 8
```

A failed call ends the conversation. What was said so far is still saved.

### One model, or three and more: a group chat

Every turn goes to a random participant, never the same one twice in a row. A failed call is noted and the chat goes on:

```bash
bun run cli mistral:MISTRAL_SMALL grok:GROK_4_7 openai:GPT6_LUNA "Be sarcastic about love"

# A single answer
bun run cli gemini "What is your favorite book?" 1
```

### Flags

The same, spelled out. Flags can't be mixed with the form above:

```bash
bun run cli --participant openai --participant grok:GROK_4_7 --topic "Tabs or spaces?" --maxTurns 6
```

| Flag                 | Meaning                                                                      |
| -------------------- | ---------------------------------------------------------------------------- |
| `--participant`      | `provider[:MODEL]`, once per participant (default: `openai` and `anthropic`) |
| `--topic`            | What to talk about                                                           |
| `--maxTurns`         | 1-100 (default: 10)                                                          |
| `--singlePromptMode` | Make it a group chat; without it, any number of participants take turns      |

### Continue a saved conversation

Every run is saved as JSON in `conversations/`, in the folder the CLI runs in (`packages/ai-chat-cli` for `bun run cli`). To add turns to one:

```bash
bun run cli continue <conversation-file> [provider[:MODEL] ...] [additionalTurns]
```

The file is a path or a name in `conversations/`. Participants come from the file unless you name others. The result is saved as a new file; the original stays as it is.

### Provider Aliases

| Alias           | Resolves To |
| --------------- | ----------- |
| `gemeni` (typo) | `gemini`    |
| `google`        | `gemini`    |
| `moonshot`      | `kimi`      |
| `z`, `z.ai`     | `zai`       |

## Playback Tools

### Conversation Playback (`play.ts`)

Plays a saved conversation JSON file as a live chat with typing animation in the terminal. Run it from `packages/ai-chat-cli`, after `bun run build:cli`.

```bash
bun dist/play.js <path-to-conversation.json>
```

**Example:**

```bash
bun dist/play.js conversations/2025-09-10T17-44-19-366Z-we-re-stoned-bro-s.json
```

**Features:**

- Typing simulation with configurable delays
- Distinct colors for each speaker
- Smooth playback of saved conversations

**Environment Variables:**

| Variable                   | Default | Description                        |
| -------------------------- | ------- | ---------------------------------- |
| `PLAY_TYPING_DELAY_MS`     | `8`     | Delay per character (typing speed) |
| `PLAY_BETWEEN_MESSAGES_MS` | `500`   | Delay between messages             |

### Screensaver Mode (`play-screensaver.ts`)

Continuously plays random conversation files from the `conversations/` directory. Run it from `packages/ai-chat-cli`, after `bun run build:cli`.

```bash
bun dist/play-screensaver.js
```

**Controls:**

- Press **Enter** to skip to next conversation
- Press **Ctrl+C** to stop

**Environment Variables:**

| Variable               | Default | Description                        |
| ---------------------- | ------- | ---------------------------------- |
| `SCREENSAVER_DELAY_MS` | `1500`  | Delay between conversation replays |

## @Chat Assistant

`@Chat` is a Claude agent (`packages/mcp-assistant`) with three tools: semantic search over this repo's Chroma index, Anthropic's web search, and a `browse` tool that fetches public pages.

In a two-model conversation, a message that mentions `@Chat` gets an answer from it, for example a topic like `"@Chat how are messages styled?"`.

### Setup

```bash
# Start Chroma
docker run -d -p 127.0.0.1:8000:8000 chromadb/chroma:1.5.9

# Index the codebase (from the repo root)
bun run chat:index

# Ask a question
bun run chat:ask "How are messages styled?"
```

### Environment Variables

| Variable                    | Default                 | Description                                                                                    |
| --------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`         | –                       | Runs the agent                                                                                 |
| `CHAT_ASSISTANT_MODEL`      | `claude-opus-5-5`       | Claude model for the agent                                                                     |
| `CHAT_ASSISTANT_EMBEDDINGS` | `openai`                | Embeddings provider: `openai`, `mistral`, `gemini` or `cohere` (needs that provider's API key) |
| `CHROMA_URL`                | `http://localhost:8000` | Chroma vector store URL                                                                        |
| `CHAT_ASSISTANT_AUTO_INDEX` | `false`                 | Server rebuilds a missing or stale index on startup                                            |
| `CHAT_ASSISTANT_COLLECTION` | `ai-chat-workspace`     | Chroma collection name                                                                         |

### Search the index from Claude Code (MCP)

The same index is exposed as a stdio MCP server with one tool, `search_codebase`. The repo's `.mcp.json` registers it as `vibe-chat`, so Claude Code offers it once you approve the project server on first start. It needs Chroma running, a built index and the embeddings key in `.env`. Results start with a note when the index is older than the files on disk; `bun run chat:index` refreshes it.

```bash
# Run it by hand, e.g. under the MCP Inspector
npx @modelcontextprotocol/inspector bun run chat:mcp
```

## Supported Providers

The CLI supports all providers configured in `@ai-chat/core`. See the main project README for the full list of supported providers and models.

### Required API Keys

Set these in the root `.env` (only for the providers you use; `.env.example` has the full list):

- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROK_API_KEY`, `DEEPSEEK_API_KEY`, `COHERE_API_KEY`, `LLAMA_API_KEY`, `Z_API_KEY` for the direct APIs
- `OPENROUTER_API_KEY` for everything else, including Gemini, Mistral, Qwen, Kimi and Perplexity

### Optional settings

| Variable                                                        | Default      | Description                                                 |
| --------------------------------------------------------------- | ------------ | ----------------------------------------------------------- |
| `CONVERSATION_TIMEOUT_MS`                                       | `300000`     | How long a two-model conversation may run                   |
| `REDIS_URL`, or `REDIS_HOST`, `REDIS_PORT` and `REDIS_PASSWORD` | – (no stats) | Redis that counts messages and keeps the latest 100 of them |

## Development

### Build

```bash
bun run build:cli
```

### Tests

```bash
bun run test:cli
```

### Project Structure

```
ai-chat-cli/
├── src/
│   ├── index.ts                 # Main entry point
│   ├── play.ts                  # Conversation playback
│   ├── play-screensaver.ts      # Screensaver mode
│   ├── commands/                # Start and continue
│   ├── config/                  # Constants, usage text, .env loading
│   ├── conversation/            # Turn-taking, group chat, prompts, saved files
│   ├── services/                # @Chat and Redis stats
│   ├── types/                   # Shared types
│   └── utils/                   # Argument parsing, participants
├── scripts/                     # @Chat: build the index, ask a question
└── tests/                       # Unit tests, and runs of the CLI with fake AIs
```
