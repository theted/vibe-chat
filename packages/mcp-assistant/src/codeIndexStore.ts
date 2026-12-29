import {
  ChromaClient,
  ChromaConnectionError,
  ChromaNotFoundError,
  type Collection,
} from "chromadb";

import {
  DEFAULT_CHROMA_URL,
  DEFAULT_COLLECTION_NAME,
  VECTOR_STORE_UNAVAILABLE_CODE,
} from "./constants.js";

const DEFAULT_HTTP_PORT = 80;
const DEFAULT_HTTPS_PORT = 443;

/** chromadb 3.x takes host/port/ssl; the app is configured with one URL. */
const createChromaClient = (chromaUrl: string): ChromaClient => {
  const { hostname, port, protocol } = new URL(chromaUrl);
  const ssl = protocol === "https:";
  const defaultPort = ssl ? DEFAULT_HTTPS_PORT : DEFAULT_HTTP_PORT;
  return new ChromaClient({
    host: hostname,
    port: port ? Number(port) : defaultPort,
    ssl,
  });
};

/** Both default to the environment (CHROMA_URL, CHAT_ASSISTANT_COLLECTION). */
export type CodeIndexLocation = {
  chromaUrl?: string;
  collectionName?: string;
};

/** The Chroma collection holding the code index, which may not exist yet. */
export class CodeIndexStore {
  readonly chromaUrl: string;
  readonly collectionName: string;
  private readonly client: ChromaClient;

  constructor({
    chromaUrl = process.env.CHROMA_URL || DEFAULT_CHROMA_URL,
    collectionName = process.env.CHAT_ASSISTANT_COLLECTION ||
      DEFAULT_COLLECTION_NAME,
  }: CodeIndexLocation = {}) {
    this.chromaUrl = chromaUrl;
    this.collectionName = collectionName;
    this.client = createChromaClient(chromaUrl);
  }

  /** The collection, or null when it hasn't been built yet. */
  find(): Promise<Collection | null> {
    return this.nullIfMissing(() =>
      this.client.getCollection({ name: this.collectionName }),
    );
  }

  async assertReachable(): Promise<void> {
    await this.withStableErrors(() => this.client.heartbeat());
  }

  /** False when there was nothing to delete. */
  async delete(): Promise<boolean> {
    const deleted = await this.nullIfMissing(async () => {
      await this.client.deleteCollection({ name: this.collectionName });
      return true;
    });
    return deleted ?? false;
  }

  findOrCreate(): Promise<Collection> {
    return this.client.getOrCreateCollection({
      name: this.collectionName,
      // Vectors are always computed by our embedder, so Chroma must not try
      // to load its own default one
      embeddingFunction: null,
    });
  }

  /** Runs a Chroma call; a connection failure gets the app's stable error code. */
  async withStableErrors<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (!(error instanceof ChromaConnectionError)) throw error;
      throw Object.assign(
        new Error(
          `Unable to reach Chroma vector store at ${this.chromaUrl}. Ensure the service is running and reachable.`,
          { cause: error },
        ),
        { code: VECTOR_STORE_UNAVAILABLE_CODE },
      );
    }
  }

  private async nullIfMissing<T>(call: () => Promise<T>): Promise<T | null> {
    try {
      return await this.withStableErrors(call);
    } catch (error) {
      if (error instanceof ChromaNotFoundError) return null;
      throw error;
    }
  }
}
