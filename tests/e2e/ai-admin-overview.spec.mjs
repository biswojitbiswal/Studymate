import { test, expect } from "@playwright/test";
import { assistantFixture } from "./assistant-fixture.mjs";

test("admin views usage totals, paginates students and filters dates without changing policies", async ({
  page,
}, testInfo) => {
  const { state } = await assistantFixture(page);
  state.user.role = "ADMIN";
  const calls = [];
  await page.route("**/api/v1/ai-usage/overview**", async (route) => {
    const url = new URL(route.request().url());
    const params = Object.fromEntries(url.searchParams);
    calls.push(params);
    const empty = params.startDate === "2026-01-01";
    const currentPage = Number(params.page || 1);
    const limit = Number(params.limit || 10);
    const counters = {
      inputTokens: empty ? 0 : 5000,
      outputTokens: empty ? 0 : 3000,
      thinkingTokens: empty ? 0 : 2000,
      totalTokens: empty ? 0 : 10000,
      requestAttempts: empty ? 0 : 25,
      activeStudents: empty ? 0 : 11,
    };
    const days = Array.from(
      {
        length:
          (new Date(params.endDate) - new Date(params.startDate)) / 86400000 +
          1,
      },
      (_, index) => ({
        date: new Date(new Date(params.startDate).getTime() + index * 86400000)
          .toISOString()
          .slice(0, 10),
        ...counters,
      }),
    );
    const students = empty
      ? []
      : Array.from(
          {
            length: Math.max(
              0,
              Math.min(limit, 11 - (currentPage - 1) * limit),
            ),
          },
          (_, index) => ({
            userId: `student-${(currentPage - 1) * limit + index + 1}`,
            name: `Student ${(currentPage - 1) * limit + index + 1}`,
            email: `student${(currentPage - 1) * limit + index + 1}@example.test`,
            ...counters,
          }),
        );
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        error: 0,
        data: {
          range: { startDate: params.startDate, endDate: params.endDate },
          totals: counters,
          days,
          students: {
            data: students,
            meta: {
              total: empty ? 0 : 11,
              totalPages: empty ? 0 : Math.ceil(11 / limit),
              page: currentPage,
              limit,
            },
          },
        },
      }),
    });
  });
  await page.goto("/dashboard/admin/ai-usage");
  await expect(
    page.getByRole("heading", { name: "Student usage overview" }),
  ).toBeVisible();
  const studentsPager = page.getByRole("navigation", {
    name: "students pagination",
  });
  const daysPager = page.getByRole("navigation", { name: "days pagination" });
  const dailyTable = page.getByRole("table", {
    name: "Daily student token and request totals in UTC",
  });
  await expect(dailyTable.getByRole("row")).toHaveCount(11);
  await page.getByRole("button", { name: "Next days", exact: true }).click();
  await expect(daysPager).toContainText("Page 2 of 3");
  await expect(studentsPager).toContainText("Page 1 of 2");
  await page.getByLabel("days rows per page").selectOption("25");
  await expect(dailyTable.getByRole("row")).toHaveCount(26);
  await expect(daysPager).toContainText("Page 1 of 2");
  await page.getByLabel("students rows per page").selectOption("25");
  await expect(studentsPager).toContainText("Page 1 of 1");
  await expect(
    page.getByRole("button", { name: "Next students", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("students rows per page").selectOption("10");
  await expect(studentsPager).toContainText("Page 1 of 2");
  await expect(
    page.getByRole("region", { name: "Total tokens", exact: true }),
  ).toContainText("10,000");
  await expect(
    page.getByRole("region", { name: "Active students", exact: true }),
  ).toContainText("11");
  await expect(
    page.getByRole("rowheader", {
      name: "Student 1 student1@example.test",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Next students" }).click();
  await expect(studentsPager).toContainText("Page 2 of 2");
  await expect(page.getByText("Student 11", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Last 7 days", exact: true }).click();
  await expect(studentsPager).toContainText("Page 1 of 2");
  await expect(daysPager).toContainText("Page 1 of 1");
  expect(calls.at(-1).page).toBe("1");
  expect(
    (new Date(calls.at(-1).endDate) - new Date(calls.at(-1).startDate)) /
      86400000,
  ).toBe(6);
  await page.screenshot({ path: testInfo.outputPath("overview.png") });
  expect(
    await page.evaluate(
      () =>
        getComputedStyle(document.documentElement).overflowY === "hidden" &&
        getComputedStyle(document.body).overflowY === "hidden",
    ),
  ).toBe(true);
  const from = await page.getByLabel("From (UTC)").boundingBox();
  const shortcut = await page
    .getByRole("button", { name: "Last 7 days", exact: true })
    .boundingBox();
  expect(
    Math.abs(from.y + from.height / 2 - shortcut.y - shortcut.height / 2),
  ).toBeLessThan(3);
  expect(
    await dailyTable.evaluate(
      (element) =>
        element.parentElement.scrollHeight <=
        element.parentElement.clientHeight,
    ),
  ).toBe(true);
  await page.getByLabel("From (UTC)").fill("2025-01-01");
  await page.getByLabel("To (UTC)").fill("2026-01-01");
  const before = calls.length;
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(
    page.getByRole("region", { name: "Usage date filters" }).getByRole("alert"),
  ).toContainText("Choose 1–90 days");
  expect(calls).toHaveLength(before);
  await page.getByLabel("From (UTC)").fill("2026-01-01");
  await page.getByLabel("To (UTC)").fill("2026-01-02");
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(
    page.getByText("No student AI usage recorded in this date range."),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Total tokens", exact: true }),
  ).toContainText("0");
  await expect(page.getByText(/estimated cost/i)).toHaveCount(0);
});
