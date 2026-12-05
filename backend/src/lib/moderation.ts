// Text moderation for player-written content (mission text, custom characters, boss names) using Jev (TypeSafe).
// Disabled without JEV_API_KEY. Fails open on network errors so a moderation outage never blocks play,
// and always applies a small local blocklist first.
const URL = process.env.JEV_URL || "https://api.typesafe.ai/v1/systemone";
const THRESHOLD = Number(process.env.JEV_THRESHOLD || 0.6);

const QUESTIONS = {
  hate: { type: "noul", instructions: "The text contains hate speech, slurs, or demeaning content about a protected group." },
  sexual: { type: "noul", instructions: "The text is sexually explicit." },
  threat: { type: "noul", instructions: "The text threatens, harasses, or encourages violence or self-harm against a real person." },
} as const;

const BLOCK = /\b(n[i1]gg(er|a)s?|f[a4]gg?ots?|k[i1]kes?|ch[i1]nks?|retards?)\b/i;

/** Community work also gets this question: grown-up but allowed, so it is labelled, not blocked. */
const MATURE_Q = { mature: { type: "noul", instructions: "The text has strong swearing, crude or sexual humour, drug or alcohol jokes, or other adult themes." } } as const;

/** `mature` is only set by moderateCommunity: the text may go up, labelled 18+. */
export type Moderation = { ok: boolean; reason?: string; mature?: boolean };
const NOPE = "That text isn't allowed.";

const joinTexts = (texts: unknown[]) => texts.filter((t) => typeof t === "string" && t.trim()).join("\n").slice(0, 2000);

/** The classifier's probability for each question, or null when it is off or could not be reached. */
async function ask(joined: string, questions: Record<string, unknown>): Promise<Record<string, number> | null> {
  const key = process.env.JEV_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ state: joined, model: process.env.JEV_MODEL || "jev-latest", questions }),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const j: any = await res.json();
    const answers = j.answers ?? j;
    const out: Record<string, number> = {};
    for (const k of Object.keys(questions)) {
      const p = Number(answers?.[k]?.noul ?? answers?.[k]);
      if (Number.isFinite(p)) out[k] = p;
    }
    return out;
  } catch {
    return null;
  }
}
const over = (p: number | undefined) => p !== undefined && p >= THRESHOLD;

/** Room setups and the judge: anything hateful, sexual or threatening is refused. */
export async function moderate(texts: unknown[]): Promise<Moderation> {
  const joined = joinTexts(texts);
  if (!joined) return { ok: true };
  if (BLOCK.test(joined)) return { ok: false, reason: NOPE };
  const a = await ask(joined, QUESTIONS);
  if (a && Object.keys(QUESTIONS).some((k) => over(a[k]))) return { ok: false, reason: NOPE };
  return { ok: true };
}

/** Community work: hate, slurs and threats are refused; sexual or adult content goes up labelled mature. */
export async function moderateCommunity(texts: unknown[]): Promise<Moderation> {
  const joined = joinTexts(texts);
  if (!joined) return { ok: true };
  if (BLOCK.test(joined)) return { ok: false, reason: NOPE };
  const a = await ask(joined, { ...QUESTIONS, ...MATURE_Q });
  if (!a) return { ok: true };
  if (over(a.hate) || over(a.threat)) return { ok: false, reason: NOPE };
  return { ok: true, mature: over(a.sexual) || over(a.mature) };
}

/** Everything a player can type into a game that other people (or the judge) will read. */
export function userText(setup: any): string[] {
  const o = setup?.opts ?? {};
  return [
    setup?.mission?.title,
    setup?.mission?.blurb,
    setup?.loadout?.boss?.name,
    setup?.loadout?.title,
    ...(Array.isArray(o.customItems) ? o.customItems.flatMap((i: any) => [i?.name, i?.universe, i?.archetype]) : []),
    ...(Array.isArray(setup?.roles) ? setup.roles.map((r: any) => r?.label) : []),
  ];
}
