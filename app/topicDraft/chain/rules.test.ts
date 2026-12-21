import { beforeAll, describe, expect, it } from "vitest";
import { addLink, buildGraph, chainDay, CHAIN_START, dailyPair, giveUp, linked, linkReason, linksOf, scoreChain, searchPeople, seasonName, shortestChain, spanOf, startChain, undoLink, type ChainFile, type ChainGraph } from "./rules";
import { CHAIN_TOPICS, loadChain } from "./topics";

// a-b-c-d in a line, with a longer way round a-x-y-d... and e on an island.
const toy: ChainFile = {
  topic: "toy",
  people: [["a", "Ann One", 2000, 2001], ["b", "Bo Two", 2000, 2002], ["c", "Cy Three", 2002, 2003], ["d", "Di Four", 2003, 2004], ["e", "Ed Five", 1990, 1990], ["x", "José O'Neal-Smith", 2001, 2005], ["y", "Bo Two", 2005, 2006]],
  teams: ["Reds", "Blues"],
  groups: [[0, 2000, [0, 1]], [1, 2001, [0, 5]], [0, 2002, [1, 2]], [0, 2003, [2, 3]], [1, 2005, [5, 6]], [1, 1990, [4]], [0, 2001, [0, 1]]],
  daily: [["a", "d"], ["d", "a"]], practice: [],
};
const g = buildGraph(toy);

describe("Six Degrees rules", () => {
  it("links people who shared a team in a season, and says which", () => {
    expect(linked(g, "a", "b")).toBe(true);
    expect(linked(g, "a", "c")).toBe(false);
    expect(linked(g, "a", "a")).toBe(false);
    expect(linkReason(g, "c", "d")).toBe("Reds, 2002-03");
    expect(linkReason(g, "a", "b")).toBe("Reds, 1999-00 to 2000-01");
    expect(seasonName(2000)).toBe("1999-00");
  });

  it("finds a shortest chain, or none", () => {
    expect(shortestChain(g, "a", "d")).toEqual(["a", "b", "c", "d"]);
    expect(shortestChain(g, "a", "e")).toBeNull();
  });

  it("finishes by itself when the last person links to the target", () => {
    let r = startChain(["a", "d"]);
    let s = addLink(g, r, "c");
    expect(s.result).toBe("miss");
    expect(s.run).toMatchObject({ chain: ["a"], misses: 1 });
    r = addLink(g, s.run, "b").run;
    s = addLink(g, r, "c");
    expect(s).toMatchObject({ result: "won", run: { chain: ["a", "b", "c", "d"], over: true, won: true, misses: 1 } });
    expect(linksOf(s.run)).toBe(3);
    expect(addLink(g, s.run, "x").run).toBe(s.run);
    expect(undoLink(s.run)).toBe(s.run);
  });

  it("undoes for free, never past the start, and refuses a repeat without a miss", () => {
    const r = addLink(g, startChain(["a", "d"]), "x").run;
    expect(addLink(g, r, "a")).toEqual({ run: r, result: "repeat" });
    expect(undoLink(r)).toMatchObject({ chain: ["a"], misses: 0 });
    expect(undoLink(undoLink(r)).chain).toEqual(["a"]);
    expect(giveUp(r)).toMatchObject({ over: true, won: false });
  });

  it("searches without accents or punctuation, and keeps namesakes apart by id", () => {
    expect(searchPeople(g, "jose oneal").map((p) => p[0])).toEqual(["x"]);
    expect(searchPeople(g, "smith").map((p) => p[0])).toEqual(["x"]);
    expect(searchPeople(g, "bo two").map((p) => p[0])).toEqual(["b", "y"]);
    expect(searchPeople(g, "b")).toEqual([]);
    expect(searchPeople(g, "  ")).toEqual([]);
  });

  it("scores only a real chain between the two ends", () => {
    const pair: [string, string] = ["a", "d"];
    expect(scoreChain(g, pair, ["a", "b", "c", "d"])).toBe(1);
    for (const bad of [["a", "d"], ["a", "c", "d"], ["b", "c", "d"], ["a", "b", "c"], ["a", "b", "a", "b", "c", "d"], ["a"], [], null, "abcd", ["a", 2, "d"], ["a", "zz", "d"], Array(40).fill("a")]) expect(scoreChain(g, pair, bad)).toBeNull();
  });

  it("names a film link by its best-known film shared, and spans film years as years", () => {
    // Films best known first: "Heat" (index 0) beats "Ronin" (index 1) though Ronin is listed first in the groups.
    const films = buildGraph({ topic: "f", kind: "film", people: [["p", "Al", 1995, 1995], ["q", "Bob", 1995, 1998], ["r", "Cy", 1998, 2001]], teams: ["Heat", "Ronin", "Other"],
      groups: [[1, 1998, [0, 1]], [0, 1995, [0, 1]], [2, 2001, [1, 2]]], daily: [], practice: [] });
    expect(linkReason(films, "p", "q")).toBe("Heat (1995)");
    expect(linkReason(films, "q", "r")).toBe("Other (2001)");
    expect(linkReason(films, "p", "r")).toBeNull();
    expect(spanOf(films, films.file.people[0]!)).toBe("1995");
    expect(spanOf(films, films.file.people[1]!)).toBe("1995 to 1998");
    expect(spanOf(g, toy.people[2]!)).toBe("2001 to 2003");
  });

  it("counts days from the launch and walks the list", () => {
    expect(chainDay(CHAIN_START)).toBe(1);
    expect(chainDay(CHAIN_START + 86_400_000)).toBe(2);
    expect(chainDay(0)).toBe(1);
    expect(dailyPair(toy, 3)).toEqual(["a", "d"]);
  });
});

describe.each(CHAIN_TOPICS.map((t) => t.id))("Six Degrees data: %s", (topic) => {
  let d: ChainGraph;
  beforeAll(async () => { d = await loadChain(topic); });

  // The daily's first six days were built this way too; from day 7 it keeps to the Normal rules (deal.test.ts).
  it("has a year of pairs, none repeated, the practice list and first days 3 or 4 links apart with at least three shortest chains", () => {
    const { daily, practice } = d.file;
    expect(daily).toHaveLength(365);
    const all = [...daily.slice(0, 6), ...practice];
    expect(new Set(all.map((p) => [...p].sort().join("|"))).size).toBe(all.length);
    const mates = d.groupsOf.map(() => null as number[] | null);
    const near = (u: number) => (mates[u] ??= [...new Set(d.groupsOf[u]!.flatMap((i) => d.file.groups[i]![2]))].filter((v) => v !== u));
    for (const [from, to] of all) {
      const a = d.at.get(from)!, b = d.at.get(to)!;
      const dist = new Int8Array(mates.length).fill(-1), ways = new Float64Array(mates.length), queue = [a];
      dist[a] = 0; ways[a] = 1;
      for (const u of queue) {
        if (dist[b]! >= 0 && dist[u]! >= dist[b]!) break;
        for (const v of near(u)) {
          if (dist[v] === -1) { dist[v] = dist[u]! + 1; queue.push(v); }
          if (dist[v] === dist[u]! + 1) ways[v]! += ways[u]!;
        }
      }
      if (![3, 4].includes(dist[b]!) || ways[b]! < 3) expect.fail(`${from} to ${to}: ${dist[b]} links, ${ways[b]} ways`);
    }
  }, 60_000);
});

describe("Six Degrees basketball", () => {
  it("knows real teammates", async () => {
    const d = await loadChain("nba");
    const id = (name: string) => searchPeople(d, name)[0]![0];
    const chain = ["Michael Jordan", "Jerry Stackhouse", "Dirk Nowitzki", "Luka Doncic", "LeBron James"].map(id);
    expect(scoreChain(d, [chain[0]!, chain[4]!], chain)).toBeGreaterThan(0);
    expect(linkReason(d, chain[0]!, chain[1]!)).toBe("Washington Wizards, 2002-03");
    expect(linked(d, chain[0]!, chain[4]!)).toBe(false);
    expect(searchPeople(d, "shaq oneal")[0]![1]).toBe("Shaquille O'Neal");
  });
});

describe("Six Degrees of Film", () => {
  it("knows real co-stars, names the film, and leaves out cameos and non-actors", async () => {
    const d = await loadChain("film");
    const id = (name: string) => searchPeople(d, name)[0]![0];
    expect(linkReason(d, id("Al Pacino"), id("Robert De Niro"))).toMatch(/^(Heat \(1995\)|The Godfather Part II \(1974\)|The Irishman \(2019\))$/);
    expect(linked(d, id("Tom Hanks"), id("Meg Ryan"))).toBe(true);
    expect(searchPeople(d, "Stan Lee").map((p) => p[1])).not.toContain("Stan Lee");
    expect(searchPeople(d, "Adolf Hitler")).toEqual([]);
  });
});

describe("Six Degrees of Football", () => {
  it("knows real teammates, by the year of the season", async () => {
    const d = await loadChain("nfl");
    const id = (name: string) => searchPeople(d, name)[0]![0];
    expect(linkReason(d, id("Tom Brady"), id("Randy Moss"))).toBe("New England Patriots, 2007 to 2010");
    expect(linkReason(d, id("Kurt Warner"), id("Marshall Faulk"))).toBe("St. Louis Rams, 1999 to 2003");
    expect(linked(d, id("Tom Brady"), id("Peyton Manning"))).toBe(false);
    expect(linked(d, id("John Elway"), id("Peyton Manning"))).toBe(false);
    expect(spanOf(d, searchPeople(d, "josh allen")[0]!)).toMatch(/^2018 to /);
  });
});

describe("Six Degrees of Soccer", () => {
  it("knows real teammates by club, and not by academy years or country", async () => {
    const d = await loadChain("soccer");
    const id = (name: string) => searchPeople(d, name)[0]![0];
    expect(linkReason(d, id("Lionel Messi"), id("Xavi"))).toMatch(/^FC Barcelona, 2004-05 to 2014-15$/);
    expect(linkReason(d, id("Carlos Tevez"), id("Juan Román Riquelme"))).toMatch(/^Boca Juniors/); // only a "sports club" on Wikidata
    expect(linkReason(d, id("Cristiano Ronaldo"), id("Wayne Rooney"))).toBe("Manchester United, 2004-05 to 2008-09");
    expect(linked(d, id("Lionel Messi"), id("Cristiano Ronaldo"))).toBe(false);
    expect(linked(d, id("Lionel Messi"), id("Diego Maradona"))).toBe(false);
    expect(linked(d, id("Lionel Messi"), id("Ángel Di María"))).toBe(true); // Paris, not only Argentina
  });
});

describe("Six Degrees of TV", () => {
  it("links main casts of one show, any season, and never through a guest role", async () => {
    const d = await loadChain("tv");
    const id = (name: string) => searchPeople(d, name)[0]![0];
    expect(linkReason(d, id("Jerry Seinfeld"), id("Julia Louis-Dreyfus"))).toBe("Seinfeld (1989)");
    expect(linkReason(d, id("Donald Glover"), id("LaKeith Stanfield"))).toBe("Atlanta (2016)");
    expect(linkReason(d, id("Cillian Murphy"), id("Helen McCrory"))).toBe("Peaky Blinders (2013)");
    expect(linkReason(d, id("Shelley Long"), id("Kirstie Alley"))).toBe("Cheers (1982)"); // never on it together
    expect(linkReason(d, id("Meghan Markle"), id("Patrick J. Adams"))).toBe("Suits (2011)");
    expect(linked(d, id("Martin Sheen"), id("Charlie Sheen"))).toBe(false); // guests on each other's shows
    expect(linked(d, id("Jennifer Aniston"), id("Bryan Cranston"))).toBe(false);
  });
  it("its practice list and first daily pairs are three or four links apart", async () => {
    const d = await loadChain("tv");
    for (const [a, b] of [...d.file.daily.slice(0, 6), ...d.file.practice]) expect([4, 5]).toContain(shortestChain(d, a, b)!.length);
  });
});
