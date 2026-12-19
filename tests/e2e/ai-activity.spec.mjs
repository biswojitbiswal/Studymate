import { test, expect } from "@playwright/test";
import { assistantFixture, ROOT } from "./assistant-fixture.mjs";

const activityData = (empty = false) => ({
  timezone: "UTC",
  generatedAt: "2026-12-19T12:00:00Z",
  streak: {
    current: empty ? 0 : 3,
    best: empty ? 0 : 4,
    activeToday: !empty,
    windowDays: 90,
  },
  days: Array.from({ length: 90 }, (_, index) => {
    const questions = empty
      ? 0
      : index >= 87
        ? 2
        : index >= 75 && index <= 78
          ? 1
          : 0;
    return {
      date: new Date(Date.UTC(2026, 11, 19 - 89 + index))
        .toISOString()
        .slice(0, 10),
      completedQuestions: questions,
      inputTokens: questions * 100,
      outputTokens: questions * 100,
      thinkingTokens: questions * 50,
      totalTokens: questions * 250,
      requestAttempts: questions,
      reservedTokens: 0,
    };
  }),
});

test("student opens their activity from the assistant, filters history and sees streaks on mobile", async ({
  page,
}, testInfo) => {
  await assistantFixture(page);
  await page.route("**/api/v1/ai-usage/me/activity", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ error: 0, data: activityData() }),
    }),
  );
  await page.goto(ROOT);
  await page.getByRole("link", { name: "My activity", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "My AI activity" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Current streak", exact: true }),
  ).toContainText("3 days");
  await expect(
    page.getByRole("region", { name: "Best streak", exact: true }),
  ).toContainText("4 days");
  await expect(
    page.getByRole("region", { name: "Questions completed", exact: true }),
  ).toContainText("10");
  await expect(
    page.getByRole("img", { name: /completed questions$/ }),
  ).toHaveCount(90);
  await expect(page.getByRole("row")).toHaveCount(8);
  await page.screenshot({
    path: testInfo.outputPath("desktop.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Show more days" }).click();
  await expect(page.getByRole("row")).toHaveCount(15);
  await page.getByRole("button", { name: "7 days", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Questions completed", exact: true }),
  ).toContainText("6");
  await expect(page.getByRole("row")).toHaveCount(8);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("region", { name: "90-day study activity" })
    .scrollIntoViewIfNeeded();
  await expect(
    page.getByRole("heading", { name: "Small steps, steady progress" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("mobile.png"),
    fullPage: false,
  });
});

test("activity remains available with no history or configured allowance", async ({
  page,
}) => {
  await assistantFixture(page);
  await page.route("**/api/v1/ai-usage/me/activity", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ error: 0, data: activityData(true) }),
    }),
  );
  await page.route("**/api/v1/ai-usage/me", (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ error: 1, message: "Usage policy not found" }),
    }),
  );
  await page.goto("/dashboard/student/ai-usage");
  await expect(
    page.getByText(/allowance has not been configured/),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Current streak", exact: true }),
  ).toContainText("0 days");
  await expect(
    page.getByText("No token usage recorded in this period yet."),
  ).toBeVisible();
});
