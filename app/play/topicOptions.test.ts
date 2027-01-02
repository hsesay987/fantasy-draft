import { describe, expect, it } from "vitest";
import { SAY_DECK_IDS } from "../topicDraft/sayless/decks";
import { PECKING_META } from "../topicDraft/pecking/meta";
import { NPAT_SETS } from "../topicDraft/npat/categories";
import { PARTY_FORMATS } from "./types";
import { FORMATS, PARTY_GAMES, ROOM_GAMES } from "./formats";
import { defaultTopic, fixedTopic, usesPartySetup, singleTopic, startPools, topicOptions, topicTitle } from "./topicOptions";

describe("where a setup starts", () => {
  it("a planned game opens on its slot's topics", () => {
    expect(startPools("imposter", ["villains"], ["superheroes"], true)).toEqual(["villains"]);
    expect(startPools("vowelparty", ["superheroes", "villains"], [], true)).toEqual(["superheroes", "villains"]);
  });

  it("with no slot topics, a tournament game starts on its own default, not the last game's topics", () => {
    expect(startPools("vote", null, ["villains"], true)).toEqual([defaultTopic("vote")]);
    expect(startPools("imposter", null, ["villains"], true)).toEqual(["superheroes"]);
    expect(startPools("vowelparty", undefined, ["villains", "superheroes"], true)).toEqual([defaultTopic("vowelparty")]);
  });

  it("outside a tournament, the room's last mix carries over when it fits this game", () => {
    expect(startPools("vowelparty", null, ["villains", "superheroes"], false)).toEqual(["villains", "superheroes"]);
    expect(startPools("vote", null, ["villains"], false)).toEqual([defaultTopic("vote")]); // not a deck
  });

  it("drops topics the game doesn't have, and a draft takes only the first", () => {
    expect(startPools("imposter", ["nope", "villains", "villains"], [], true)).toEqual(["villains"]);
    expect(startPools("snake", ["villains", "superheroes"], [], true)).toEqual(["villains"]);
    expect(startPools("mafia", ["villains"], [], true)).toEqual(["mafia"]);
  });

  it("a game with no topics at all (Loadout) starts with none, in a tournament or not", () => {
    expect(startPools("loadout", ["villains"], ["superheroes"], true)).toEqual([]);
    expect(startPools("loadout", null, [], true)).toEqual([]);
    expect(startPools("loadout", null, ["superheroes"], false)).toEqual([]);
  });

  it("every game but Mafia and Loadout has topics, and each default is one of them", () => {
    for (const f of ["imposter", "vote", "insync", "partytrivia", "vowelplay", "vowelparty", "snake", "feud"] as const) {
      expect(topicOptions(f).length).toBeGreaterThan(0);
      expect(topicOptions(f).map((o) => o.id)).toContain(defaultTopic(f));
    }
    expect(topicOptions("mafia")).toEqual([]);
    expect(topicOptions("loadout")).toEqual([]);
  });

  it("names a slot's topics", () => {
    expect(topicTitle("imposter", null)).toBeNull();
    expect(topicTitle("vowelparty", ["superheroes", "villains"])).toBe("Superheroes and Villains");
  });

  it("Pecking Order offers every list, with its source and date, and plays from several", () => {
    const opts = topicOptions("pecking");
    expect(opts.map((o) => o.id)).toEqual(PECKING_META.map((m) => m.id));
    expect(opts[0]!.title).toBe(PECKING_META[0]!.title);
    expect(opts[0]!.blurb).toContain(`as of ${PECKING_META[0]!.asOf}`);
    expect(opts[0]!.blurb).toContain(PECKING_META[0]!.source);
    expect(startPools("pecking", ["cities", "rivers"], [], true)).toEqual(["cities", "rivers"]);
    expect(topicTitle("pecking", ["cities", "rivers"])).toBe("Most populous cities and Longest rivers");
  });

  it("Say Less offers every deck with the par decks first, shows par, and mixes several", () => {
    const opts = topicOptions("sayless");
    expect(opts.map((o) => o.id)).toEqual(SAY_DECK_IDS);
    expect(opts.slice(0, 3).map((o) => o.id)).toEqual(["easy", "medium", "hard"]);
    expect(opts[0]!.blurb).toContain("Par 2");
    expect(singleTopic("sayless")).toBe(false);
    expect(startPools("sayless", ["easy", "hard"], [], true)).toEqual(["easy", "hard"]);
    expect(topicTitle("sayless", ["easy", "hard"])).toBe("Easy and Hard");
  });

  it("every party format, Pecking Order included, is set up on PartySetup, and no draft is", () => {
    for (const f of PARTY_FORMATS) expect(usesPartySetup(f)).toBe(true);
    expect(usesPartySetup("sayless")).toBe(true);
    expect(usesPartySetup("snake")).toBe(false);
    expect(usesPartySetup("menu")).toBe(false);
  });
});

describe("Top Rung", () => {
  it("is set up on PartySetup and mixes the same trivia topics as Party Trivia", () => {
    expect(usesPartySetup("toprung")).toBe(true);
    expect(singleTopic("toprung")).toBe(false);
    expect(topicOptions("toprung")).toEqual(topicOptions("partytrivia"));
    expect(topicOptions("toprung").length).toBeGreaterThan(1);
    expect(defaultTopic("toprung")).toBe(defaultTopic("partytrivia"));
    const [a, b] = topicOptions("toprung").map((o) => o.id);
    expect(startPools("toprung", [a!, b!], [], true)).toEqual([a, b]);
  });
});

describe("Mind Link", () => {
  it("is set up on PartySetup and plays from its one word pool", () => {
    expect(usesPartySetup("mindlink")).toBe(true);
    expect(singleTopic("mindlink")).toBe(false);
    expect(topicOptions("mindlink")).toEqual([{ id: "words", title: "Everyday words" }]);
    expect(defaultTopic("mindlink")).toBe("words");
    expect(startPools("mindlink", null, [], true)).toEqual(["words"]);
    expect(startPools("mindlink", null, ["villains"], false)).toEqual(["words"]);
  });
  it("has a fixed topic, so the lineup offers no topic choice; every other game keeps its choice", () => {
    expect(fixedTopic("mindlink")).toEqual({ id: "words", title: "Everyday words" });
    const fixed = [...FORMATS, ...PARTY_GAMES, ...ROOM_GAMES].map((f) => f.id as Parameters<typeof fixedTopic>[0]).filter((f) => fixedTopic(f));
    expect(fixed).toEqual(["mindlink", "turncoat", "punchline", "tallorder", "bluff"]);
    expect(fixedTopic("imposter")).toBeNull();
    expect(fixedTopic("mafia")).toBeNull();
  });
});

describe("NPAT", () => {
  it("lists Classic first, then every set, with no answer data behind it", () => {
    const ids = topicOptions("npat").map((o) => o.id);
    expect(ids[0]).toBe("classic");
    expect(ids).toEqual([...NPAT_SETS.map((s) => s.id), "questions"]);
    expect(topicOptions("npat")[0]!.blurb).toBe("Name, Place, Animal, Thing");
  });

  it("is a party game with one set at a time", () => {
    expect(usesPartySetup("npat")).toBe(true);
    expect(singleTopic("npat")).toBe(true);
    expect(defaultTopic("npat")).toBe("classic");
    expect(startPools("npat", ["film", "tv"], [], true)).toEqual(["film"]);
    expect(startPools("npat", null, ["cat:name"], false)).toEqual(["classic"]); // a Custom mix is not a set
    expect(topicTitle("npat", ["food"])).toBe("Food");
  });
});

describe("community decks in a lineup", () => {
  const deck = "custom:abcd2345";
  it("a planned game opens on its community deck, alone", () => {
    expect(startPools("dodge", [deck], [], true)).toEqual([deck]);
    expect(startPools("partytrivia", [deck], [], true)).toEqual([deck]);
  });
  it("a game that takes no decks ignores one", () => {
    expect(startPools("imposter", [deck], [], true)).toEqual(startPools("imposter", null, [], true));
  });
  it("names the deck from the titles it is given, else as a community deck", () => {
    expect(topicTitle("dodge", [deck], [{ id: deck, title: "Office lists" }])).toBe("Office lists");
    expect(topicTitle("dodge", [deck])).toBe("Community deck");
  });
});
