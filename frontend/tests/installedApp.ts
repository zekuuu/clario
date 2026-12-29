import type { Page } from "@playwright/test";

export const newer = { version: "9.9.9", notes: "Test notes", preview: false, size: 59 * 1024 * 1024, personal: true };

/** Stands in for the installed app: "offers" are the check_update answers in order, the last one repeats. */
export async function installedApp(page: Page, offers: unknown[], download: "works" | "slow" | "broken" = "works") {
  await page.route("**/health", route => route.fulfill({ json: { status: "ok" } }));
  await page.route("**/api/v1/validation/recent", route => route.fulfill({ json: [] }));
  await page.route("**/setup/legacy-data", route => route.fulfill({ json: { available: false, session_count: 0 } }));
  await page.addInitScript(({ answers, mode }) => {
    const calls: { command: string; args: unknown }[] = [];
    let checks = 0;
    Object.assign(window, {
      isTauri: true,
      __CLARIO_TEST_INSTALLED__: true,
      updateCalls: calls,
      __TAURI_INTERNALS__: {
        transformCallback: () => 1,
        invoke: (command: string, args: unknown) => {
          calls.push({ command, args });
          if (command === "check_update") {
            const answer = answers[Math.min(checks++, answers.length - 1)];
            return answer === "offline" ? Promise.reject("Could not connect to GitHub.") : Promise.resolve(answer);
          }
          if (command !== "download_update") return Promise.resolve(null);
          if (mode === "broken") return Promise.reject("The update could not be downloaded.");
          if (mode === "slow") return new Promise(resolve => Object.assign(window, { finishDownload: () => resolve(true) }));
          return Promise.resolve(true);
        },
      },
    });
  }, { answers: offers, mode: download });
}

export const commands = (page: Page) =>
  page.evaluate(() => (window as unknown as { updateCalls: { command: string }[] }).updateCalls.map(call => call.command));
