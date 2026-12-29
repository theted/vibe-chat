/**
 * Loads .env from the current folder and then from the repo root, where the
 * keys live. `bun run cli` runs inside this package, so the root's file isn't
 * picked up by itself. A variable that is already set wins.
 *
 * Import this first: other modules read the environment while they load.
 */

import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(MODULE_DIR, "../../../..");

dotenv.config({
  path: [path.resolve(".env"), path.join(REPO_ROOT, ".env")],
});
