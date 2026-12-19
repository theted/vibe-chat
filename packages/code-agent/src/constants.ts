/**
 * Limits and defaults for the code agent. Every read tool caps its output:
 * results go straight into @Chat's context window, and one huge file or
 * grep would crowd out everything else.
 */

export const DEFAULT_PORT = 3010;
export const MCP_PATH = "/mcp";
export const HEALTH_PATH = "/health";

export const MCP_SERVER_NAME = "vibe-chat-code-agent";
export const MCP_SERVER_VERSION = "0.1.0";

export const DEFAULT_REPO = "theted/vibe-chat";
export const DEFAULT_BRANCH = "master";
export const DEFAULT_WORKSPACE_DIR = "/workspace";

// Reads fetch at most this often; the repo only changes on a merge
export const REPO_REFRESH_INTERVAL_MS = 60_000;
export const GIT_TIMEOUT_MS = 60_000;

export const READ_FILE_MAX_LINES = 400;
export const READ_FILE_MAX_BYTES = 60_000;
export const LIST_FILES_MAX_RESULTS = 300;
export const GREP_MAX_MATCHES = 80;
export const GREP_MAX_LINE_CHARS = 240;
export const GREP_TIMEOUT_MS = 15_000;
export const GIT_LOG_DEFAULT_LIMIT = 15;
export const GIT_LOG_MAX_LIMIT = 50;
export const PR_MAX_FILES_LISTED = 60;

export const GITHUB_API_URL = "https://api.github.com";
export const GITHUB_API_VERSION = "2022-11-28";
export const GITHUB_REQUEST_TIMEOUT_MS = 15_000;

// Secrets live in these; the agent never needs to read them
// (a nested checkout's .git too)
export const BLOCKED_PATH_PATTERNS = [
  /(^|\/)\.git(\/|$)/,
  /(^|\/)\.env[^/]*(\/|$)/,
];
