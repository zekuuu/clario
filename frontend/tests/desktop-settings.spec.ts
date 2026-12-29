import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { commands, installedApp, newer } from "./installedApp";

const currentVersion = (JSON.parse(readFileSync("package.json", "utf-8")) as { version: string }).version;

test("settings expose update preferences and keep them across reopen", async ({ page }) => {
  await page.route("**/health", route => route.fulfill({ json: { status: "ok" } }));
  await page.route("**/api/v1/validation/recent", route => route.fulfill({ json: [] }));
  await page.route("**/setup/legacy-data", route => route.fulfill({ json: { available: false, session_count: 0 } }));
  await page.goto("/");
  await page.getByRole("button", { name: "Settings & updates" }).click();
  const dialog = page.getByRole("dialog", { name: "Settings & updates" });
  await expect(dialog).toBeVisible();
  const auto = dialog.getByRole("switch", { name: /Update automatically/ });
  const preview = dialog.getByRole("switch", { name: /Get early versions/ });
  await expect(auto).toBeChecked();
  await expect(preview).not.toBeChecked();
  await auto.press("Space");
  await preview.press("Space");
  await dialog.getByRole("button", { name: "Close settings" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Settings & updates" }).click();
  await expect(auto).not.toBeChecked();
  await expect(preview).toBeChecked();
  await expect(dialog.getByRole("button", { name: "Uninstall options" })).toBeDisabled();
});

test("a new version downloads unseen, then one notice appears without taking focus", async ({ page }) => {
  await installedApp(page, [newer], "slow");
  await page.goto("/");
  await expect.poll(() => commands(page)).toEqual(["check_update", "download_update"]);
  await expect(page.getByText("Clario 9.9.9")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { finishDownload: () => void }).finishDownload());
  await expect(page.getByText("Clario 9.9.9 is ready")).toBeVisible();
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
});

test("the update installs by itself on the home screen, and Later stops it until the next start", async ({ page }) => {
  await page.clock.install();
  await installedApp(page, [newer]);
  await page.goto("/");
  await expect(page.getByText("Clario will restart in less than a minute to finish the update.")).toBeVisible();
  await page.getByRole("button", { name: "Later" }).click();
  await page.clock.runFor("05:00");
  expect(await commands(page)).not.toContain("install_update");
  await expect(page.getByRole("button", { name: "Settings & updates, update available" })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Clario 9.9.9 is ready")).toBeVisible();
  await page.clock.runFor("00:31");
  await expect.poll(() => commands(page)).toContain("install_update");
});

test("the update never restarts Clario by itself while a session is being set up", async ({ page }) => {
  await page.clock.install();
  await installedApp(page, [newer]);
  await page.goto("/upload");
  await expect(page.getByText("Restart Clario to finish the update.")).toBeVisible();
  await page.clock.runFor("05:00");
  expect(await commands(page)).not.toContain("install_update");
});

test("an all-users install waits for a click because Windows asks for permission", async ({ page }) => {
  await page.clock.install();
  await installedApp(page, [{ ...newer, personal: false }]);
  await page.goto("/");
  await expect(page.getByText("Restart Clario to finish the update.")).toBeVisible();
  await page.clock.runFor("05:00");
  expect(await commands(page)).not.toContain("install_update");
});

test("a version released while Clario is open is found by the next automatic check", async ({ page }) => {
  await page.clock.install();
  await installedApp(page, [null, "offline", { ...newer, personal: false }]);
  await page.goto("/");
  await expect.poll(() => commands(page)).toEqual(["check_update"]);
  await page.clock.runFor("06:00:01");
  await expect.poll(async () => (await commands(page)).length).toBe(2);
  await expect(page.getByText("Clario 9.9.9")).toHaveCount(0);
  // A check that failed is tried again sooner.
  await page.clock.runFor("15:01");
  await expect(page.getByText("Clario 9.9.9 is ready")).toBeVisible();
  // A downloaded update is not checked again, which would drop it.
  await page.clock.runFor("12:00:01");
  expect((await commands(page)).filter(command => command === "check_update")).toHaveLength(3);
});

test("a failed background download offers another try", async ({ page }) => {
  await installedApp(page, [newer], "broken");
  await page.goto("/");
  await expect(page.getByText("The update could not be downloaded.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update now" })).toBeVisible();
});

test("the next start says whether the update worked", async ({ page }) => {
  await installedApp(page, [{ ...newer, version: currentVersion }, null]);
  await page.goto("/");
  await page.getByRole("button", { name: "Restart now" }).click();
  await expect(page.getByText("Clario will close and open again by itself.")).toBeVisible();
  await page.reload();
  await expect(page.getByText(`Clario was updated to version ${currentVersion}.`)).toBeVisible();
  await page.evaluate(() => localStorage.setItem("clario:updates:installing", "9.9.9"));
  await page.reload();
  await expect(page.getByText("The update did not finish.")).toBeVisible();
});

test("a version that failed to install never restarts Clario by itself again", async ({ page }) => {
  await page.clock.install();
  await installedApp(page, [newer]);
  await page.goto("/");
  await page.getByRole("button", { name: "Restart now" }).click();
  for (let start = 0; start < 2; start += 1) {
    await page.reload();
    await expect(page.getByText("Restart Clario to finish the update.")).toBeVisible();
    await page.clock.runFor("05:00");
    expect(await commands(page)).not.toContain("install_update");
  }
});

test("turning automatic checks off stops them", async ({ page }) => {
  await page.clock.install();
  await installedApp(page, [newer]);
  await page.addInitScript(() => localStorage.setItem("clario:updates:auto-check", "false"));
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Settings & updates" })).toBeVisible();
  await page.clock.runFor("12:00:01");
  expect(await commands(page)).not.toContain("check_update");
});

test("Check now shows that it is working before it shows the result", async ({ page }) => {
  await installedApp(page, [null]);
  await page.addInitScript(() => localStorage.setItem("clario:updates:auto-check", "false"));
  await page.goto("/");
  await page.getByRole("button", { name: "Settings & updates" }).click();
  const dialog = page.getByRole("dialog", { name: "Settings & updates" });
  await expect(dialog.getByText("Not checked yet")).toBeVisible();
  await dialog.getByRole("button", { name: "Check now" }).click();
  await expect(dialog.getByText("Checking for updates…")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Checking…" })).toBeDisabled();
  await expect(dialog.getByText("Clario is up to date")).toBeVisible();
  await expect(dialog.getByText(/^Last checked today at/)).toBeVisible();
});

test("a very slow start explains itself and still opens without a click", async ({ page }) => {
  await page.clock.install();
  await installedApp(page, [null]);
  let ready = false;
  await page.route("**/health", route => ready ? route.fulfill({ json: { status: "ok" } }) : route.abort());
  await page.goto("/");
  await expect(page.getByText("Starting Clario…")).toBeVisible();
  await expect(async () => {
    await page.clock.runFor("00:10");
    await expect(page.getByText("Still starting…")).toBeVisible({ timeout: 100 });
  }).toPass();
  await expect(page.getByText("Failed to fetch")).toHaveCount(0);
  ready = true;
  await expect(async () => {
    await page.clock.runFor("00:02");
    await expect(page.getByRole("heading", { name: "Validation sessions" })).toBeVisible({ timeout: 100 });
  }).toPass();
});
