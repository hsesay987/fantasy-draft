import { describe, expect, it } from "vitest";
import { applyFill, bestTable, draftFromTable, gridOf, nameColumn, numberColumns, numberOf, rankScale, SKIP_STAT, tableOf, wikiPage, type WikiTable } from "./wikiImport";

describe("wikiPage", () => {
  it("reads the language and page from a Wikipedia link", () => {
    expect(wikiPage("https://en.wikipedia.org/wiki/List_of_tallest_buildings")).toEqual({ host: "en.wikipedia.org", page: "List_of_tallest_buildings" });
    expect(wikiPage("en.m.wikipedia.org/wiki/List_of_rivers_by_length#Longest")).toEqual({ host: "en.wikipedia.org", page: "List_of_rivers_by_length" });
    expect(wikiPage("https://fr.wikipedia.org/wiki/Liste_des_pays_par_population?x=1")).toEqual({ host: "fr.wikipedia.org", page: "Liste_des_pays_par_population" });
  });
  it("refuses other sites and links without a page", () => {
    expect(wikiPage("https://evil.com/wiki/List")).toBeNull();
    expect(wikiPage("https://en.wikipedia.org.evil.com/wiki/List")).toBeNull();
    expect(wikiPage("https://en.wikipedia.org/")).toBeNull();
    expect(wikiPage("not a link")).toBeNull();
  });
});

describe("numberOf", () => {
  it("reads plain, comma and decimal numbers", () => {
    expect(numberOf("1,234")).toBe(1234);
    expect(numberOf("828.0")).toBe(828);
    expect(numberOf("−12.5")).toBe(-12.5);
  });
  it("drops footnotes, units and money signs, and reads scale words", () => {
    expect(numberOf("$2.923 billion[4]")).toBe(2_923_000_000);
    expect(numberOf("6,650 km (4,130 mi)")).toBe(6650);
    expect(numberOf("1.4 million")).toBe(1_400_000);
    expect(numberOf("37 %")).toBe(37);
  });
  it("gives null for cells with no number", () => {
    expect(numberOf("—")).toBeNull();
    expect(numberOf("")).toBeNull();
    expect(numberOf("n/a")).toBeNull();
  });
});

describe("rankScale", () => {
  it("puts the top value at 100 and the bottom at 0, by rank", () => {
    expect(rankScale([10, 1000, 100])).toEqual([0, 100, 50]);
  });
  it("gives ties the same score and a single value 50", () => {
    expect(rankScale([5, 5, 9])).toEqual([0, 0, 100]);
    expect(rankScale([7])).toEqual([50]);
    expect(rankScale([3, 3])).toEqual([50, 50]);
  });
});

const table: WikiTable = {
  caption: "Tallest buildings",
  headers: ["Rank", "Name", "Height (m)", "Floors", "City"],
  rows: [
    ["1", "Burj Khalifa[1]", "828", "163", "Dubai"],
    ["2", "Merdeka 118", "678.9", "118", "Kuala Lumpur"],
    ["3", "Shanghai Tower", "632", "—", "Shanghai"],
    ["4", "", "601", "120", "Mecca"],
    ["5", "Burj Khalifa", "828", "163", "Dubai"],
    ["6", "Ping An", "599", "115", "Shenzhen"],
  ],
};

describe("draftFromTable", () => {
  it("writes editor lines from the chosen columns, scaled 0 to 100, with an optional group", () => {
    const d = draftFromTable(table, { name: 1, stats: [2, 3], group: 4 });
    expect(d.stats).toBe("Height, Floors");
    expect(d.body.split("\n")).toEqual([
      "Burj Khalifa | Dubai | 100 | 100",
      "Merdeka 118 | Kuala Lumpur | 50 | 50",
      "Ping An | Shenzhen | 0 | 0",
    ]);
    expect(d.dropped).toBe(3);
  });
  it("caps the pool at the limit, keeping the first rows", () => {
    const rows = Array.from({ length: 200 }, (_, i) => [`P${i}`, String(i)]);
    const d = draftFromTable({ caption: "", headers: ["Name", "Score"], rows }, { name: 0, stats: [1] }, 120);
    expect(d.body.split("\n")).toHaveLength(120);
  });
  it("keeps the | out of names so a line still splits right", () => {
    const d = draftFromTable({ caption: "", headers: ["Name", "A"], rows: [["A | B", "1"], ["C", "2"]] }, { name: 0, stats: [1] });
    expect(d.body.split("\n")[0]).toBe("A / B | 0");
    expect(draftFromTable({ caption: "", headers: ["Name", "A"], rows: [["Avatar †", "1"], ["Up*", "2"]] }, { name: 0, stats: [1] }).body).toBe("Avatar | 0\nUp | 100");
  });
});

describe("numberColumns and nameColumn", () => {
  it("finds the columns that are mostly numbers and the first mostly-text column", () => {
    expect(numberColumns(table)).toEqual([0, 2, 3]);
    expect(nameColumn(table)).toBe(1);
  });
});

describe("applyFill", () => {
  it("puts the fill in and adds one even lens when there are none", () => {
    const f = applyFill({ title: "T", description: "", body: "old", stats: "x", lenses: "" }, { stats: "Height, Floors", body: "A | 1 | 2" });
    expect(f).toMatchObject({ title: "T", stats: "Height, Floors", body: "A | 1 | 2", lenses: "Best overall | 2 | 2" });
  });
  it("keeps the author's lenses when the stat count is the same", () => {
    expect(applyFill({ title: "", description: "", body: "", stats: "a, b", lenses: "Mine | 3 | 0" }, { stats: "a, b", body: "A | 1 | 2" }).lenses).toBe("Mine | 3 | 0");
    expect(applyFill({ title: "", description: "", body: "", stats: "a", lenses: "Mine | 3" }, { stats: "a, b", body: "A | 1 | 2" }).lenses).toBe("Best overall | 2 | 2");
  });
});

describe("tableOf and gridOf", () => {
  const cell = (text: string, th = false, colspan = 1, rowspan = 1) => ({ th, text, colspan, rowspan });
  it("names columns from two header rows and repeats cells spanning rows", () => {
    const grid = gridOf([
      [cell("Name", true, 1, 2), cell("Height[14]", true, 2), cell("City", true, 1, 2)],
      [cell("m", true), cell("ft", true)],
      [cell("Burj Khalifa"), cell("828"), cell("2,717"), cell("Dubai", false, 1, 2)],
      [cell("Ping An"), cell("599"), cell("1,965")],
    ]);
    const t = tableOf("Tallest[2]", grid);
    expect(t.caption).toBe("Tallest");
    expect(t.headers).toEqual(["Name", "Height · m", "Height · ft", "City"]);
    expect(t.rows).toEqual([["Burj Khalifa", "828", "2,717", "Dubai"], ["Ping An", "599", "1,965", "Dubai"]]);
  });
  it("leaves rank, year and picture columns out of the default stats", () => {
    expect(["Rank", "Peak", "", "Year", "Ref", "Height"].filter((h) => SKIP_STAT.test(h))).toEqual(["Rank", "Peak", "", "Year", "Ref"]);
  });
});

describe("bestTable", () => {
  it("starts on the table with the most rows", () => {
    const t = (n: number): WikiTable => ({ caption: "", headers: ["a", "b"], rows: Array.from({ length: n }, () => ["x", "1"]) });
    expect(bestTable([t(2), t(50), t(10)])).toBe(1);
  });
});
