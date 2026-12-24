import { expect, test } from "@playwright/test";

test("settings expose opt-in update preferences and keep them across reopen", async ({ page }) => {
  await page.route("**/health", route => route.fulfill({ json: { status: "ok" } }));
  await page.route("**/api/v1/validation/recent", route => route.fulfill({ json: [] }));
  await page.route("**/setup/legacy-data", route => route.fulfill({ json: { available: false, session_count: 0 } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Settings & updates" }).click();
  const dialog = page.getByRole("dialog", { name: "Settings & updates" });
  await expect(dialog).toBeVisible();
  const auto = dialog.getByRole("switch", { name: /Check at startup/ });
  const preview = dialog.getByRole("switch", { name: /Include preview releases/ });
  await expect(auto).not.toBeChecked();
  await expect(preview).not.toBeChecked();
  await auto.press("Space");
  await preview.press("Space");
  await dialog.getByRole("button", { name: "Close settings" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Settings & updates" }).click();
  await expect(auto).toBeChecked();
  await expect(preview).toBeChecked();
  await expect(dialog.getByRole("button", { name: "Uninstall options" })).toBeDisabled();
});
