import { createServer } from "node:http";
import { test, expect } from "@playwright/test";
import { assistantFixture, CONVERSATION, ROOT } from "./assistant-fixture.mjs";

test("streams through the real Next.js proxy before completion and confirms only the saved answer", async ({
  page,
}) => {
  const { state } = await assistantFixture(page);
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const server = createServer(async (request, response) => {
    if (
      request.method !== "POST" ||
      !request.url?.endsWith("/messages/stream")
    ) {
      response.writeHead(404, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({ message: "Isolated stream fixture endpoint only." }),
      );
      return;
    }
    let body = "";
    for await (const part of request) body += part;
    if (!body) {
      response.writeHead(400);
      response.end("Missing request body");
      return;
    }
    const dto = JSON.parse(body);
    const identity = { conversationId: CONVERSATION, requestId: dto.requestId };
    const frame = (event, data) =>
      response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    state.generations++;
    state.sends.push(dto);
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    frame("start", identity);
    frame("delta", { ...identity, text: "## Streaming answer\n\nFirst part." });
    await gate;
    const common = {
      ...identity,
      status: "COMPLETED",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const userMessage = {
      ...common,
      id: "eeeeeeeeeeeeeeeeeeeeeeee",
      role: "USER",
      sequence: 1,
      content: dto.message,
    };
    const assistantMessage = {
      ...common,
      id: "ffffffffffffffffffffffff",
      role: "ASSISTANT",
      sequence: 2,
      content: "## Streaming answer\n\nFirst part. Second part.",
    };
    state.messages.push(userMessage, assistantMessage);
    frame("delta", { ...identity, text: " Second part." });
    frame("complete", { ...identity, userMessage, assistantMessage });
    response.end();
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(3199, "127.0.0.1", resolve);
  });
  try {
    // This POST goes through Next's real /api rewrite; other APIs stay isolated.
    await page.route("**/messages/stream", (route) => route.continue());
    await page.goto(`${ROOT}/${CONVERSATION}`);
    await page
      .getByRole("textbox", { name: "Your question" })
      .fill("Explain scope");
    await page
      .getByRole("button", { name: "Send question", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Streaming answer" }),
    ).toBeVisible();
    await expect(page.getByText("Answering…", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy answer" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("textbox", { name: "Your question" }),
    ).toBeDisabled();
    await expect(page.getByText(/Second part/)).toHaveCount(0);
    release();
    await expect(
      page.getByText("First part. Second part.", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy answer" })).toHaveCount(
      1,
    );
    await expect(
      page.getByRole("textbox", { name: "Your question" }),
    ).toBeEnabled();
    expect(state.generations).toBe(1);
  } finally {
    release();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("refreshes an expired session once and preserves the streaming request ID", async ({
  page,
}) => {
  const { state } = await assistantFixture(page);
  const ids = [];
  await page.route("**/messages/stream", async (route) => {
    ids.push(route.request().postDataJSON().requestId);
    if (ids.length === 1)
      return route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ error: 1, message: "Expired token" }),
      });
    return route.fallback();
  });
  await page.goto(`${ROOT}/${CONVERSATION}`);
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Explain scope");
  await page
    .getByRole("button", { name: "Send question", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A clearer explanation" }),
  ).toBeVisible();
  expect(ids).toHaveLength(2);
  expect(ids[1]).toBe(ids[0]);
  expect(state.generations).toBe(1);
});
