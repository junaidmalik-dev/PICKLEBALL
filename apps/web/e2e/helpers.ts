import { expect, type Page } from "@playwright/test";

export const won = (page: Page, team: "a" | "b") =>
  page.getByTestId(`panel-${team}`).getByRole("button", { name: "Won the rally" });

/** Taps a result and waits until the next one would be accepted. */
export async function rally(page: Page, team: "a" | "b") {
  await won(page, team).click();
  await expect(won(page, team)).toBeDisabled();
  await expect(won(page, team)).toBeEnabled();
}

export async function startMatch(page: Page, url = "/") {
  await page.goto(url);
  await page.getByRole("link", { name: "New match" }).click();
  await page.getByRole("button", { name: "Start match" }).click();
  await expect(page.getByTestId("call")).toHaveText("0–0–2");
}

export const expectLive = async (page: Page, call: string, server: string) => {
  await expect(page.getByTestId("call")).toHaveText(call);
  await expect(page.getByTestId("server")).toHaveText(server);
};

export async function openMore(page: Page, item?: string | RegExp) {
  await page.getByRole("button", { name: "More" }).click();
  if (item) await page.getByRole("dialog").getByRole("button", { name: item }).click();
}

/** Sets the points through the correction form. */
export async function correctTo(page: Page, a: number, b: number, teams = ["Team 1", "Team 2"]) {
  await openMore(page, "Correct the score");
  const dialog = page.getByRole("dialog");
  for (const [team, target] of [[teams[0], a], [teams[1], b]] as const) {
    const group = dialog.getByRole("group", { name: `Points, ${team}` });
    let now = Number(await group.locator("output").textContent());
    while (now !== target) {
      const button = now < target ? /One more/ : /One fewer/;
      await group.getByRole("button", { name: button }).click();
      now += now < target ? 1 : -1;
    }
  }
  await dialog.getByRole("button", { name: "Save correction" }).click();
  await expect(dialog).toBeHidden();
}
