import { test, expect } from "@playwright/test";
import {
  assistantFixture,
  CONVERSATION,
  OTHER_CONVERSATION,
  ROOT,
  history,
} from "./assistant-fixture.mjs";

test("creates a conversation, submits once, renders math, renames and deletes", async ({
  page,
}) => {
  const { state } = await assistantFixture(page, { empty: true });
  await page.goto(ROOT);
  await expect(
    page.getByRole("heading", { name: "What are we learning today?" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Explain quadratic equations");
  await page
    .getByRole("button", { name: "Send question", exact: true })
    .click();
  await expect(page).toHaveURL(/study-assistant\/[a-f\d]{24}$/);
  await expect(
    page.getByRole("heading", { name: "A clearer explanation" }),
  ).toBeVisible();
  await expect(page.locator(".katex-display")).toHaveCount(1);
  expect(state.sends).toHaveLength(1);
  expect(state.generations).toBe(1);
  expect(state.sends[0].requestId).toMatch(
    /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i,
  );
  await page
    .getByRole("button", { name: "Options for Explain quadratic equations" })
    .click();
  await page.getByRole("menuitem", { name: "Rename", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Conversation name" })
    .fill("My algebra notes");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(
    page.getByRole("heading", { name: "My algebra notes", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Options for My algebra notes" })
    .click();
  await page.getByRole("menuitem", { name: "Delete", exact: true }).click();
  await page
    .getByRole("button", { name: "Delete conversation", exact: true })
    .click();
  await expect(page).toHaveURL(ROOT);
  await expect(
    page.getByRole("link", { name: "My algebra notes", exact: true }),
  ).toHaveCount(0);
});

test("reuses the original request ID after an uncertain response and a reload", async ({
  page,
}) => {
  const { state } = await assistantFixture(page, { lostOnce: true });
  await page.goto(`${ROOT}/${CONVERSATION}`);
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Explain factoring");
  await page
    .getByRole("button", { name: "Send question", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Retry safely" }),
  ).toBeVisible();
  const original = state.sends[0].requestId;
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Retry safely" }),
  ).toBeVisible();
  expect(state.sends).toHaveLength(1);
  await page.getByRole("button", { name: "Retry safely" }).click();
  await expect(
    page.getByRole("heading", { name: "A clearer explanation" }),
  ).toBeVisible();
  expect(state.sends).toHaveLength(2);
  expect(state.sends[1].requestId).toBe(original);
  expect(state.generations).toBe(1);
  await expect(
    page.getByRole("article", { name: "Your question" }),
  ).toHaveCount(1);
});

test("loads the newest messages first and paginates older messages without duplication", async ({
  page,
}) => {
  await assistantFixture(page, { messages: history() });
  await page.goto(`${ROOT}/${CONVERSATION}`);
  await expect(page.getByText("Question 21", { exact: true })).toBeVisible();
  await expect(page.getByText("Question 1", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Load older messages" }).click();
  await expect(page.getByText("Question 1", { exact: true })).toHaveCount(1);
  await expect(
    page.getByRole("article", { name: "Your question" }),
  ).toHaveCount(21);
});

test("retries a confirmed failed question with one click and a new request ID", async ({
  page,
}) => {
  const messages = history(1).map((row) => ({
    ...row,
    status: "FAILED",
    failureStatus: 502,
  }));
  const { state } = await assistantFixture(page, { messages });
  await page.goto(`${ROOT}/${CONVERSATION}`);
  await page
    .getByRole("button", { name: "Retry question", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A clearer explanation" }),
  ).toBeVisible();
  expect(state.sends).toHaveLength(1);
  expect(state.sends[0].message).toBe("Question 1");
  expect(state.sends[0].requestId).not.toBe(messages[0].requestId);
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toHaveValue("");
});

test("recovers an already saved answer after a lost response without generating again", async ({
  page,
}) => {
  const { state } = await assistantFixture(page, {
    lostOnce: true,
    saveBeforeLoss: true,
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
  expect(state.sends).toHaveLength(1);
  expect(state.generations).toBe(1);
  await expect(
    page.getByRole("article", { name: "Your question" }),
  ).toHaveCount(1);
});

test("blocks new questions when daily quota is exhausted", async ({ page }) => {
  const { state } = await assistantFixture(page, { exhausted: true });
  await page.goto(ROOT);
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toBeDisabled();
  await expect(page.getByText(/used your daily AI allowance/)).toBeVisible();
  expect(state.sends).toHaveLength(0);
});

test("clears an unsent draft for a new chat and supports keyboard submission", async ({
  page,
}) => {
  const { state } = await assistantFixture(page, { empty: true });
  await page.goto(ROOT);
  const question = page.getByRole("textbox", { name: "Your question" });
  await question.fill("An unsent draft");
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(question).toHaveValue("");
  await question.fill("Explain fractions");
  await question.press("Shift+Enter");
  await question.press("End");
  await question.pressSequentially("with an example");
  expect(state.sends).toHaveLength(0);
  await question.press("Enter");
  await expect(
    page.getByRole("heading", { name: "A clearer explanation" }),
  ).toBeVisible();
  expect(state.sends).toHaveLength(1);
  expect(state.sends[0].message).toBe("Explain fractions\nwith an example");
});

test("renders answer formatting without executing HTML or loading model-provided images", async ({
  page,
}) => {
  const content =
    "## Safe answer\n\n<script>window.assistantUnsafe = true</script>\n\n[Bad link](javascript:alert(1))\n\n![tracking](https://example.invalid/tracking.png)\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```js\nconst x = 1;\n```";
  await assistantFixture(page, { messages: history(1, content) });
  await page.goto(`${ROOT}/${CONVERSATION}`);
  await expect(
    page.getByRole("heading", { name: "Safe answer" }),
  ).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(1);
  await expect(page.locator("pre code")).toContainText("const x = 1");
  await expect(page.locator('a[href^="javascript:"]')).toHaveCount(0);
  await expect(page.locator('img[src*="example.invalid"]')).toHaveCount(0);
  expect(await page.evaluate(() => window.assistantUnsafe)).toBeUndefined();
});

test("keeps the composer visible and provides conversation navigation on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await assistantFixture(page);
  await page.goto(ROOT);
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Send question", exact: true }),
  ).toBeInViewport();
  await page.getByRole("button", { name: "Open study conversations" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page
    .getByRole("link", { name: "Algebra revision", exact: true })
    .click();
  await expect(page).toHaveURL(`${ROOT}/${CONVERSATION}`);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("does not place a background answer in the conversation currently being viewed", async ({
  page,
}) => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const { state } = await assistantFixture(page, { holdAnswer: gate });
  await page.goto(`${ROOT}/${CONVERSATION}`);
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Private algebra question");
  await page
    .getByRole("button", { name: "Send question", exact: true })
    .click();
  await expect.poll(() => state.sends.length).toBe(1);
  await page.getByRole("link", { name: "Science notes", exact: true }).click();
  await expect(page).toHaveURL(`${ROOT}/${OTHER_CONVERSATION}`);
  release();
  await expect(
    page.getByText("Private algebra question", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "Algebra revision", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A clearer explanation" }),
  ).toBeVisible();
  expect(state.generations).toBe(1);
});
