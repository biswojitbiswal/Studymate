import { test, expect } from "@playwright/test";
import { assistantFixture, ROOT } from "./assistant-fixture.mjs";

test("admin creates, edits, disables and enables a role policy", async ({
  page,
}) => {
  const { state } = await assistantFixture(page);
  state.user.role = "ADMIN";
  const policies = [];
  const writes = [];
  await page.route("**/api/v1/ai-usage/limits**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data = policies;
    if (request.method() !== "GET") {
      const body = request.postDataJSON();
      writes.push({ method: request.method(), body, path });
      if (request.method() === "POST") {
        data = { id: "policy1", isEnabled: true, ...body };
        policies.push(data);
      } else {
        data = policies.find((policy) => path.includes(`/${policy.role}`));
        Object.assign(data, body);
      }
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ error: 0, data }),
    });
  });
  await page.goto("/dashboard/admin/ai-usage");
  await page.getByRole("tab", { name: "Policies", exact: true }).click();
  const student = page.getByRole("region", { name: "STUDENT policy" });
  await expect(student.getByText("Not configured")).toBeVisible();
  await student.getByRole("button", { name: "Configure STUDENT" }).click();
  await page.getByLabel("Daily tokens per user", { exact: true }).fill("30000");
  await page.getByRole("button", { name: "Save policy", exact: true }).click();
  await expect(student.getByText("Enabled", { exact: true })).toBeVisible();
  expect(writes[0].body).toEqual({
    role: "STUDENT",
    maxInputCharacters: 5000,
    maxInputTokens: 8000,
    maxOutputTokens: 1000,
    dailyTokenLimit: 30000,
    maxRequestsPerMinute: 5,
  });
  await student.getByRole("button", { name: "Edit STUDENT policy" }).click();
  await page.getByLabel("Daily tokens per user", { exact: true }).fill("40000");
  await page.getByRole("button", { name: "Save policy", exact: true }).click();
  await expect(student.getByText("40,000", { exact: true })).toBeVisible();
  expect(writes[1].body).not.toHaveProperty("role");
  await student.getByRole("button", { name: "Disable STUDENT AI" }).click();
  await expect(student.getByText("Disabled", { exact: true })).toBeVisible();
  await student.getByRole("button", { name: "Enable STUDENT AI" }).click();
  await expect(student.getByText("Enabled", { exact: true })).toBeVisible();
  expect(writes.slice(2).map((item) => item.body)).toEqual([
    { isEnabled: false },
    { isEnabled: true },
  ]);
});

test("student sees a missing-policy explanation and cannot send until configured", async ({
  page,
}) => {
  const { state } = await assistantFixture(page, { empty: true });
  let configured = false;
  await page.route("**/api/v1/ai-usage/me", async (route) => {
    await route.fulfill({
      status: configured ? 200 : 404,
      contentType: "application/json",
      body: JSON.stringify(
        configured
          ? { error: 0, data: state.usage }
          : { error: 1, message: "Usage policy not found for role: STUDENT" },
      ),
    });
  });
  await page.goto(ROOT);
  await expect(
    page.getByText("AI allowance not configured", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toBeDisabled();
  expect(state.sends).toHaveLength(0);
  configured = true;
  await page.getByRole("button", { name: "Refresh daily allowance" }).click();
  await expect(
    page.getByRole("textbox", { name: "Your question" }),
  ).toBeEnabled();
  await expect(
    page.getByText("18,000 tokens available", { exact: true }),
  ).toBeVisible();
});
