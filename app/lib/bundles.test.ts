import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// What a page downloads before it can start is everything it imports, so one import in the wrong place puts a big data
// file on every page. This walks the import graph and fails when that happens. import() doesn't count: it loads later.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join("/");

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? path.join(ROOT, spec.slice(2)) : path.resolve(path.dirname(from), spec);
  return [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")].find((c) => fs.existsSync(c) && fs.statSync(c).isFile()) ?? null;
}
const IMPORT = /^\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["'](\.{1,2}\/[^"']+|@\/[^"']+)["']/gm;
function reached(...entries: string[]): Set<string> {
  const seen = new Set<string>(), stack = entries.map((e) => path.join(ROOT, e));
  while (stack.length) {
    const f = stack.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    if (/\.tsx?$/.test(f)) for (const m of fs.readFileSync(f, "utf8").matchAll(IMPORT)) { const r = resolve(f, m[1]!); if (r) stack.push(r); }
  }
  return new Set([...seen].map(rel));
}

const isBank = (f: string) => f === "app/topicDraft/trivia/index.ts" || f === "app/topicDraft/trivia/sourced.json";
const isHints = (f: string) => f === "app/topicDraft/party/imposterHints.json";
/** Tall Order's answers and Stat Bluff's truths: a player could look them up. */
const isSecretDeck = (f: string) => f === "app/topicDraft/tallorder/cards.ts" || f === "app/topicDraft/bluff/cards.ts";
const isCatalog = (f: string) => f.startsWith("app/topicDraft/catalogs/") && f !== "app/topicDraft/catalogs/provenance.json";
const found = (test: (f: string) => boolean, ...entries: string[]) => [...reached(...entries)].filter(test);

describe("what pages download up front", () => {
  it("finds the data where it is really imported", () => {
    expect(found(isBank, "app/topicDraft/trivia/index.ts")).toHaveLength(2);
    expect(found(isCatalog, "app/topicDraft/core.ts").length).toBeGreaterThan(10);
    expect(reached("app/room/[code]/page.tsx").has("app/topicDraft/core.ts")).toBe(true);
  });

  it("keeps the catalogs, questions and hints off every page's shell, the home page and the hubs", () => {
    const shell = ["app/layout.tsx", "app/page.tsx", "app/daily/page.tsx", "app/friends/page.tsx", "app/trivia/page.tsx", "app/pinpoint/page.tsx", "app/toprung/page.tsx"];
    expect(found((f) => isBank(f) || isHints(f) || isCatalog(f), ...shell)).toEqual([]);
  });

  it("loads the question bank and the hints only for games that need them", () => {
    const pages = ["app/room/[code]/page.tsx", "app/play/[format]/page.tsx", "app/play/[format]/game/page.tsx", "app/daily/[game]/page.tsx", "app/trivia/page.tsx", "app/toprung/[pool]/page.tsx", "app/play/views/FeudView.tsx"];
    expect(found((f) => isBank(f) || isHints(f) || isSecretDeck(f), ...pages)).toEqual([]);
  });
});
