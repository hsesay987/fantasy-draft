import { describe, expect, it } from "vitest";
import { missionsWith } from "./communityMissions";
import { missionsFor } from "../topicDraft/missions";

const deck = { kind: "criteria", title: "Office heroes", content: { topic: "superheroes", missions: [{ title: "Survive the all-hands", weights: [0, 3, 0, 3, 0] }] } };

describe("community missions on the draft setup", () => {
  it("puts a published mission set first, for its own topic only", () => {
    const list = missionsWith("superheroes", missionsFor("superheroes"), deck);
    expect(list[0]).toEqual({ id: "cm-0", title: "Survive the all-hands", blurb: "", weights: { intellect: 3, durability: 3 } });
    expect(list.slice(1)).toEqual(missionsFor("superheroes"));
    expect(missionsWith("villains", missionsFor("villains"), deck)).toEqual(missionsFor("villains"));
  });
  it("ignores anything that isn't a valid mission set", () => {
    expect(missionsWith("superheroes", missionsFor("superheroes"), null)).toEqual(missionsFor("superheroes"));
    expect(missionsWith("superheroes", missionsFor("superheroes"), { ...deck, kind: "vote" })).toEqual(missionsFor("superheroes"));
    expect(missionsWith("superheroes", missionsFor("superheroes"), { ...deck, content: { topic: "superheroes", missions: [] } })).toEqual(missionsFor("superheroes"));
  });
});
