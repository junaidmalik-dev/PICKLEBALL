import { expect, test } from "@playwright/test";
import { correctTo, expectLive, openMore, rally, startMatch, won } from "./helpers";

test("starts in two taps and follows score, server and side", async ({ page }) => {
  await startMatch(page);
  await expectLive(page, "0–0–2", "Player 1 serves from the right");
  await rally(page, "a");
  await expectLive(page, "1–0–2", "Player 1 serves from the left");
  await rally(page, "b");
  await expectLive(page, "0–1–1", "Player 3 serves from the right");
  await expect(page.getByTestId("panel-b")).toHaveAttribute("data-serving", "true");
  await rally(page, "a");
  await expectLive(page, "0–1–2", "Player 4 serves from the left");
  await page.getByRole("button", { name: "Undo" }).click();
  await expectLive(page, "0–1–1", "Player 3 serves from the right");
  await page.getByRole("button", { name: "Undo" }).click();
  await expectLive(page, "1–0–2", "Player 1 serves from the left");
  await page.getByRole("button", { name: "No point" }).click();
  await expect(page.getByTestId("result")).toHaveText("Replay, no point");
  await expectLive(page, "1–0–2", "Player 1 serves from the left");
});

test("a tap anywhere on a team's half of the court counts for that team", async ({ page }) => {
  await startMatch(page);
  const digits = (await page.getByTestId("score-a").boundingBox())!;
  await page.mouse.click(digits.x + digits.width / 2, digits.y + digits.height / 2);
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
});

test("the same players can play again with one tap from the result", async ({ page }) => {
  await page.goto("/#/new");
  await page.getByRole("radio", { name: "Singles", exact: true }).check();
  await page.getByRole("combobox", { name: "Player" }).first().fill("Ana");
  await page.getByRole("combobox", { name: "Player" }).last().fill("Ben");
  await page.getByRole("button", { name: "Start match" }).click();
  await correctTo(page, 10, 0, ["Ana", "Ben"]);
  await won(page, "a").click();
  await page.getByRole("link", { name: "Play again" }).click();
  await expect(page.getByRole("radio", { name: "Singles", exact: true })).toBeChecked();
  await expect(page.getByRole("combobox", { name: "Player" }).last()).toHaveValue("Ben");
  await page.getByRole("button", { name: "Start match" }).click();
  await expectLive(page, "0–0", "Ana serves from the right");
});

test("a double tap counts once", async ({ page }) => {
  await startMatch(page);
  await won(page, "a").dblclick({ force: true });
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
  await expect(won(page, "a")).toBeEnabled();
  await expect(page.getByTestId("call")).toHaveText("1–0–2");
});

test("plays a game to the end, with change of ends, history and undo", async ({ page }) => {
  await startMatch(page);
  for (let i = 0; i < 6; i++) await rally(page, "a");
  await expect(page.getByText("Time to change ends")).toBeVisible();
  await page.getByRole("button", { name: "Changed", exact: true }).click();
  await expect(page.getByText("Time to change ends")).toBeHidden();
  for (let i = 0; i < 4; i++) await rally(page, "a");
  await won(page, "a").click();
  await expect(page.getByRole("heading", { name: "Team 1 won the match" })).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("call")).toHaveText("10–0–2");
  await expect(won(page, "a")).toBeEnabled();
  await won(page, "a").click();
  await page.getByRole("link", { name: "Match details" }).click();
  await expect(page.getByText("Won by Team 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "11 of 11" })).toBeVisible();
  await page.getByText("Everything recorded").click();
  await expect(page.getByText("(undone)")).toHaveCount(1);

  await page.goto("/");
  await expect(page.getByRole("link", { name: /Resume/ })).toHaveCount(0);
});

test("best of three singles with rally scoring moves to game 2", async ({ page }) => {
  await page.goto("/#/new");
  await page.getByRole("radio", { name: "Singles", exact: true }).check();
  await page.getByRole("combobox", { name: "Player" }).first().fill("Ana");
  await page.getByRole("combobox", { name: "Player" }).last().fill("Ben");
  await page.getByText("Match rules:").click();
  await page.getByRole("radio", { name: "Rally", exact: true }).check();
  await page.getByRole("radio", { name: "7", exact: true }).check();
  await page.getByRole("radio", { name: "Best of 3", exact: true }).check();
  await page.getByRole("button", { name: "Start match" }).click();
  await expectLive(page, "0–0", "Ana serves from the right");
  await rally(page, "b");
  await expectLive(page, "1–0", "Ben serves from the left");
  for (let i = 0; i < 5; i++) await rally(page, "b");
  await won(page, "b").click();
  await expect(page.getByRole("heading", { name: "Ben won game 1" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Ben" })).toBeChecked();
  await page.getByRole("button", { name: "Start game 2" }).click();
  await expectLive(page, "0–0", "Ben serves from the right");
  await expect(page.getByTestId("panel-b")).toContainText("Games won: 1");
});

test("corrections, technical fouls and retirement", async ({ page }) => {
  await startMatch(page);
  await openMore(page, "Correct the score");
  const more = page.getByRole("button", { name: "One more for Team 1" });
  for (let i = 0; i < 13; i++) await more.click();
  await expect(page.getByText("would have ended before 13–0")).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  await correctTo(page, 5, 3);
  await expect(page.getByTestId("call")).toHaveText("5–3–2");
  await openMore(page, "Technical foul");
  await page.getByRole("button", { name: "Foul by Team 1" }).click();
  await expect(page.getByTestId("call")).toHaveText("4–3–2");

  await openMore(page, "End match early");
  await page.getByRole("button", { name: "Team 1 retired" }).click();
  await expect(page.getByRole("heading", { name: "Team 2 won the match" })).toBeVisible();
});

test("time-outs count down and run out", async ({ page }) => {
  await page.clock.install();
  await startMatch(page);
  for (const left of [2, 1]) {
    await openMore(page, `Team 1 (${left} left)`);
    await expect(page.getByRole("heading", { name: "Time-out, Team 1" })).toBeVisible();
    await expect(page.getByRole("timer")).toHaveText("1:00");
    await page.clock.runFor(61_000);
    await expect(page.getByText("Time is up")).toBeVisible();
    await page.getByRole("button", { name: "Resume play" }).click();
  }
  await openMore(page);
  await expect(page.getByRole("button", { name: "Team 1 (0 left)" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Team 2 (2 left)" })).toBeEnabled();
});
