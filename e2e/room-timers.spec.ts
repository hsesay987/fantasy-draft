import { expect, test, type Browser, type Page } from "@playwright/test";

const API = "http://localhost:4100";
const mission = { id: "e2e", title: "Alien invasion", blurb: "", weights: { power: 1, intellect: 1 } };

/** The host opens a room through the API (as the Create room button does) and gets its seat in the browser. */
async function hostRoom(browser: Browser, setup: Record<string, unknown>): Promise<{ code: string; ann: Page; bob: Page }> {
  const res = await fetch(`${API}/play-rooms`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Ann", setup }) });
  expect(res.ok).toBe(true);
  const { code, token } = (await res.json()) as { code: string; token: string };
  const ann = await (await browser.newContext()).newPage();
  await ann.addInitScript(([c, t]) => localStorage.setItem(`toppic:v2:seat:${c}`, t), [code, token] as const);
  await ann.goto(`/room/${code}`);
  // The second player joins on their own phone, by the room link.
  const bob = await (await browser.newContext()).newPage();
  await bob.goto(`/room/${code}`);
  await bob.getByLabel("Your name").fill("Bob");
  await bob.getByRole("button", { name: "Join room" }).click();
  await expect(ann.getByText("Bob", { exact: true }).first()).toBeVisible();
  await ann.getByRole("button", { name: /Start game/ }).click();
  return { code, ann, bob };
}

test("Blind Rank: two phones take turns, and the pick timer moves a stalled player on", async ({ browser }) => {
  const { ann, bob } = await hostRoom(browser, { format: "blind", pool: "superheroes", mission, opts: { rankSize: 4, timerSeconds: 10 } });

  // Ann goes first; Bob watches her turn.
  await expect(ann.getByText("Ann: where does it go?")).toBeVisible();
  await expect(bob.getByText("Ann is ranking…")).toBeVisible();
  await expect(ann.getByRole("timer")).toBeVisible();
  await ann.getByRole("button", { name: /Place here/ }).first().click();

  // Bob's turn reaches both phones.
  await expect(bob.getByText("Bob: where does it go?")).toBeVisible();
  await expect(ann.getByText("Bob is ranking…")).toBeVisible();

  // Bob stalls: at zero (10 s) the server places his item and it is Ann's turn again.
  await expect(ann.getByText("Ann: where does it go?")).toBeVisible({ timeout: 25_000 });
  await expect(bob.getByText("Ann is ranking…")).toBeVisible();
});

test("Positions: one clock for the round fills and locks a player who never finished", async ({ browser }) => {
  const roles = [{ id: "lead", label: "Leader", weights: { power: 1 } }, { id: "brain", label: "Brain", weights: { intellect: 1 } }];
  const { ann, bob } = await hostRoom(browser, { format: "position", pool: "superheroes", mission, roles, opts: { timerSeconds: 5, handExtra: 2 } });

  await expect(ann.getByText(/assign your lineup/)).toBeVisible();
  await expect(bob.getByText(/assign your lineup/)).toBeVisible();
  // Two roles at 5 s each: one 10 s clock on both phones.
  await expect(ann.getByRole("timer")).toBeVisible();
  await expect(bob.getByRole("timer")).toBeVisible();

  // Nobody assigns anything. At the bell the server fills both line-ups and the game ends on both phones.
  await expect(ann.getByText(/assign your lineup/)).toBeHidden({ timeout: 30_000 });
  await expect(bob.getByText(/assign your lineup/)).toBeHidden({ timeout: 30_000 });
});
