import test from "node:test";
import assert from "node:assert/strict";
import { readAIStream } from "../src/lib/ai-stream.mjs";
import {
  failureState,
  isConversationId,
  mergeReply,
  outboxKey,
  sortedMessages,
  withOutbox,
} from "../src/lib/study-assistant.mjs";

const user = {
  id: "u1",
  role: "USER",
  content: "Question",
  requestId: "r1",
  sequence: 1,
  status: "COMPLETED",
  createdAt: "2026-12-19T10:00:00Z",
};
const answer = {
  id: "a1",
  role: "ASSISTANT",
  content: "Answer",
  requestId: "r1",
  sequence: 2,
  status: "COMPLETED",
  createdAt: "2026-12-19T10:00:01Z",
};
const reply = { userMessage: user, assistantMessage: answer };

const identity = { conversationId: "c1", requestId: "r1" };
const streamReply = {
  ...identity,
  userMessage: { ...user, conversationId: "c1" },
  assistantMessage: { ...answer, conversationId: "c1" },
};
const frame = (event, data) =>
  `event: ${event}\r\ndata: ${JSON.stringify(data)}\r\n\r\n`;
const streamed = (text) => {
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (const byte of bytes) controller.enqueue(new Uint8Array([byte]));
        controller.close();
      },
    }),
    { headers: { "content-type": "text/event-stream" } },
  );
};

test("stream decoding survives UTF-8 and CRLF split across network reads", async () => {
  const previews = [];
  const result = await readAIStream(
    streamed(
      ": heartbeat\r\n\r\n" +
        frame("delta", { ...identity, text: "Hello " }) +
        frame("delta", { ...identity, text: "世界" }) +
        frame("complete", streamReply),
    ),
    { ...identity, onDelta: (text) => previews.push(text) },
  );
  assert.deepEqual(previews, ["Hello ", "Hello 世界"]);
  assert.deepEqual(result, streamReply);
});

test("an interrupted stream never confirms a partial answer", async () => {
  await assert.rejects(
    readAIStream(
      streamed(frame("delta", { ...identity, text: "Partial" })),
      identity,
    ),
    (error) => failureState(error) === "uncertain",
  );
});

test("stream errors retain the backend status and quota explanation", async () => {
  await assert.rejects(
    readAIStream(
      streamed(
        frame("error", {
          ...identity,
          status: 429,
          message: "Insufficient daily quota",
        }),
      ),
      identity,
    ),
    (error) =>
      error.response.status === 429 &&
      error.message === "Insufficient daily quota",
  );
});

test("stream replies cannot attach to a different question or conversation", async () => {
  await assert.rejects(
    readAIStream(
      streamed(
        frame("delta", { ...identity, requestId: "other", text: "Wrong" }),
      ),
      identity,
    ),
  );
  await assert.rejects(
    readAIStream(
      streamed(
        frame("complete", {
          ...streamReply,
          assistantMessage: {
            ...streamReply.assistantMessage,
            requestId: "other",
          },
        }),
      ),
      identity,
    ),
  );
});

test("stream previews overlay pending messages and never replace a completed answer", () => {
  const entry = {
    ...identity,
    message: "Question",
    partialText: "Partial",
    status: "sending",
  };
  const pending = withOutbox(
    [{ ...answer, status: "PENDING", content: "" }],
    entry,
  );
  assert.equal(
    pending.find((row) => row.role === "ASSISTANT").content,
    "Partial",
  );
  assert.equal(
    withOutbox([answer], entry).find((row) => row.role === "ASSISTANT").content,
    "Answer",
  );
});

test("network, timeout, conflict and server failures preserve an uncertain submission", () => {
  for (const status of [undefined, 408, 409, 500, 502, 503])
    assert.equal(failureState({ response: { status } }), "uncertain");
  for (const status of [400, 403, 404, 422, 429])
    assert.equal(failureState({ response: { status } }), "failed");
});
test("cached replies replace pending placeholders exactly once", () => {
  const old = {
    pages: [
      {
        data: [
          { ...answer, content: "", status: "PENDING" },
          { ...user, status: "PENDING" },
        ],
        meta: { nextCursor: "oldest", hasMore: true },
      },
    ],
    pageParams: [undefined],
  };
  const merged = mergeReply(mergeReply(old, reply), reply);
  assert.deepEqual(sortedMessages(merged.pages), [user, answer]);
  assert.equal(merged.pages[0].meta.nextCursor, "oldest");
  assert.equal(old.pages[0].data[0].status, "PENDING");
});
test("new replies preserve older pages and pagination", () => {
  const old = {
    pages: [
      { data: [], meta: { nextCursor: "c1" } },
      {
        data: [{ ...user, id: "older", requestId: "older", sequence: 0 }],
        meta: { nextCursor: null },
      },
    ],
    pageParams: [undefined, "c1"],
  };
  const merged = mergeReply(old, reply);
  assert.equal(merged.pages[1].data[0].id, "older");
  assert.deepEqual(merged.pageParams, [undefined, "c1"]);
  assert.equal(sortedMessages(merged.pages).length, 3);
});
test("an outbox question never duplicates a persisted question or placeholder", () => {
  const entry = {
    message: "Question",
    requestId: "r1",
    conversationId: "c1",
    status: "uncertain",
    createdAt: user.createdAt,
  };
  assert.equal(withOutbox([user, answer], entry).length, 2);
  const rows = withOutbox([user], entry);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].role, "ASSISTANT");
  assert.equal(rows[1].requestId, "r1");
});
test("history is chronological and deduplicated across overlapping pages", () => {
  assert.deepEqual(
    sortedMessages([{ data: [answer, user] }, { data: [user] }]),
    [user, answer],
  );
});
test("outbox entries are isolated by student and conversation", () => {
  assert.notEqual(
    outboxKey("student-a", "conversation"),
    outboxKey("student-b", "conversation"),
  );
  assert.notEqual(outboxKey("student-a", "one"), outboxKey("student-a", "two"));
});
test("invalid conversation URL IDs cannot enable API queries", () => {
  assert.equal(isConversationId("a".repeat(24)), true);
  for (const value of [undefined, "", "../another-user", "not-an-id"])
    assert.equal(isConversationId(value), false);
});
