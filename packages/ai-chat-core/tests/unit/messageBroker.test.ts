import { describe, expect, it, spyOn } from "bun:test";
import { MessageBroker } from "@/orchestrator/MessageBroker.js";
import type { ContextMessage } from "@/types/orchestrator.js";

const message = (
  content: string,
  overrides: Partial<ContextMessage> = {},
): ContextMessage => ({
  sender: "Ada",
  senderType: "user",
  content,
  roomId: "default",
  ...overrides,
});

const makeBroker = (config = {}) => {
  const broker = new MessageBroker({ processingDelayMs: 0, ...config });
  const delivered: string[] = [];
  broker.on("message-ready", ({ content }) => delivered.push(content));
  return { broker, delivered };
};

/** Lets the delivery loop (one macrotask per message) run dry. */
const drain = async (broker: MessageBroker) => {
  while (
    broker.getQueueStatus().isProcessing ||
    broker.getQueueStatus().queueLength > 0
  ) {
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
};

describe("MessageBroker", () => {
  it("delivers people's messages before AI replies queued earlier", async () => {
    const { broker, delivered } = makeBroker();

    // The first is taken at once; the rest wait and are reordered
    broker.enqueueMessage(message("first"));
    broker.enqueueMessage(message("background", { senderType: "ai" }));
    broker.enqueueMessage(
      message("answer", { senderType: "ai", priority: 500 }),
    );
    broker.enqueueMessage(message("person"));
    await drain(broker);

    expect(delivered).toEqual(["first", "person", "answer", "background"]);
  });

  it("stamps an id and a timestamp on messages that lack them", async () => {
    const broker = new MessageBroker({ processingDelayMs: 0 });
    const seen: ContextMessage[] = [];
    broker.on("message-ready", (queued) => seen.push(queued));

    broker.enqueueMessage(message("hello"));
    broker.enqueueMessage(message("kept", { id: "mine", timestamp: 42 }));
    await drain(broker);

    expect(seen[0].id).toMatch(/^msg_\d+_[a-z0-9]+$/);
    expect(typeof seen[0].timestamp).toBe("number");
    expect(seen[1]).toMatchObject({ id: "mine", timestamp: 42 });
  });

  it("keeps delivering after a listener throws", async () => {
    const broker = new MessageBroker({ processingDelayMs: 0 });
    const delivered: string[] = [];
    const errors: unknown[] = [];
    broker.on("message-ready", ({ content }) => {
      if (content === "bad") throw new Error("handler blew up");
      delivered.push(content);
    });
    broker.on("message-error", ({ error }) => errors.push(error));

    broker.enqueueMessage(message("bad"));
    broker.enqueueMessage(message("good"));
    await drain(broker);
    broker.enqueueMessage(message("later"));
    await drain(broker);

    expect(delivered).toEqual(["good", "later"]);
    expect(errors).toHaveLength(1);
    expect(broker.getQueueStatus().isProcessing).toBe(false);
  });

  it("survives a failure nobody is listening for", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => undefined);
    const broker = new MessageBroker({ processingDelayMs: 0 });
    const delivered: string[] = [];
    broker.on("message-ready", ({ content }) => {
      if (content === "bad") throw new Error("handler blew up");
      delivered.push(content);
    });

    broker.enqueueMessage(message("bad"));
    broker.enqueueMessage(message("good"));
    await drain(broker);

    expect(delivered).toEqual(["good"]);
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("drops a message when the queue is full instead of throwing", async () => {
    const logged = spyOn(console, "error").mockImplementation(() => undefined);
    const { broker, delivered } = makeBroker({ maxQueueSize: 1 });

    broker.enqueueMessage(message("one")); // taken for delivery at once
    broker.enqueueMessage(message("two")); // fills the queue
    expect(() => broker.enqueueMessage(message("three"))).not.toThrow();
    await drain(broker);

    expect(delivered).toEqual(["one", "two"]);
    logged.mockRestore();
  });
});
