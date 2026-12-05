// The editors write every kind of custom game as plain lines, one thing per line, parts split by "|".
// This file turns those lines into what checkCustom reads, and a saved game back into lines.
import type { CustomDodge, CustomDraft, CustomGameData, CustomHotAir, CustomInSync, CustomCriteria, CustomKind, CustomNpat, CustomSayLess, CustomSummit, CustomVote } from "../topicDraft/custom";

/** What an editor form holds. `body` is the main list; drafts also have stats and lenses, Vote an optional question. */
export type EditorFields = { title: string; description: string; body: string; noun?: string; stats?: string; lenses?: string; ask?: string; topic?: string };

/** How each kind's lines are written, shown above the box. */
export const LINE_HELP: Record<CustomKind, { label: string; format: string; hint: string }> = {
  draft: { label: "Things to draft", format: "Name | Group | stat | stat …", hint: "One per line. Group is optional. Stats are 0 to 100, in the order of your stat names." },
  summit: { label: "Categories and clues", format: "# Category, then: Question | Right | Wrong | Wrong | Wrong", hint: "Start each category with #, then its 4 clues, easiest first." },
  hotair: { label: "Questions", format: "Question | Top answer | Next | Next …", hint: "One question per line with 3 to 5 answers, most popular first." },
  vote: { label: "Cards", format: "Prompt | Side A | Side B", hint: "One card per line. The room votes for a side." },
  insync: { label: "Pairs", format: "One end | Other end", hint: "One pair of opposites per line." },
  sayless: { label: "Secret words", format: "Word | par", hint: "One word per line. Par (2, 3 or 4) is how many clue words a good describer needs; leave it off for 3." },
  dodge: { label: "Categories", format: "Category", hint: "One category per line, each with a few obvious answers." },
  criteria: { label: "Missions", format: "Mission | Blurb | weight | weight …", hint: "One mission per line. The blurb is optional. Weights are 0 to 3, in the order of the topic's stats shown above." },
  npat: { label: "Questions", format: "Question", hint: "One open question per line, answered with a single word or name: \"Something in a junk drawer\"." },
};

const lines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const parts = (l: string) => l.split("|").map((p) => p.trim());
const nums = (xs: string[]) => xs.map((x) => Number(x));

export function blankFields(kind: CustomKind): EditorFields {
  return { title: "", description: "", body: "", ...(kind === "draft" ? { noun: "", stats: "", lenses: "" } : {}), ...(kind === "vote" ? { ask: "" } : {}), ...(kind === "criteria" ? { topic: "superheroes" } : {}) };
}

/** The editor's lines as the input checkCustom expects. Never throws; checkCustom reports what is missing. */
export function toInput(kind: CustomKind, f: EditorFields): { kind: CustomKind; title: string; description: string; content: unknown } {
  const base = { kind, title: f.title, description: f.description };
  const body = lines(f.body);
  switch (kind) {
    case "draft": {
      const stats = (f.stats ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const items = body.map((l) => {
        const [name = "", ...rest] = parts(l);
        const grouped = rest.length > stats.length;
        return { name, ...(grouped && rest[0] ? { group: rest[0] } : {}), values: nums(grouped ? rest.slice(1) : rest) };
      });
      const lenses = lines(f.lenses ?? "").map((l) => { const [title = "", ...w] = parts(l); return { title, weights: nums(w) }; });
      return { ...base, content: { noun: f.noun ?? "", stats, items, lenses } };
    }
    case "summit": {
      const categories: { name: string; clues: { q: string; right: string; wrong: string[] }[] }[] = [];
      for (const l of body) {
        if (l.startsWith("#")) { categories.push({ name: l.replace(/^#+/, "").trim(), clues: [] }); continue; }
        const [q = "", right = "", ...wrong] = parts(l);
        if (!categories.length) categories.push({ name: "", clues: [] });
        categories[categories.length - 1]!.clues.push({ q, right, wrong });
      }
      return { ...base, content: { categories } };
    }
    case "hotair": return { ...base, content: { surveys: body.map((l) => { const [q = "", ...answers] = parts(l); return { q, answers }; }) } };
    case "vote": return { ...base, content: { ask: f.ask ?? "", cards: body.map((l) => { const [prompt = "", a = "", b = ""] = parts(l); return { prompt, a, b }; }) } };
    case "insync": return { ...base, content: { pairs: body.map((l) => { const [left = "", right = ""] = parts(l); return { left, right }; }) } };
    case "sayless": return { ...base, content: { words: body.map((l) => { const [name = "", par] = parts(l); return { name, par: Number(par) || 3 }; }) } };
    case "dodge": return { ...base, content: { categories: body } };
    case "npat": return { ...base, content: { questions: body } };
    case "criteria": {
      const missions = body.map((l) => {
        const [title = "", ...rest] = parts(l);
        // A second part that isn't a number is the blurb.
        const blurb = rest.length && rest[0] !== "" && Number.isNaN(Number(rest[0])) ? rest.shift() : undefined;
        return { title, ...(blurb ? { blurb } : {}), weights: nums(rest) };
      });
      return { ...base, content: { topic: f.topic ?? "", missions } };
    }
  }
}

/** A saved game back into editor lines. */
export function fromContent(g: Pick<CustomGameData, "kind" | "title" | "description" | "content">): EditorFields {
  const base = { title: g.title, description: g.description };
  switch (g.kind) {
    case "draft": {
      const d = g.content as CustomDraft;
      return { ...base, noun: d.noun, stats: d.stats.join(", "), body: d.items.map((i) => [i.name, ...(i.group ? [i.group] : []), ...i.values].join(" | ")).join("\n"), lenses: d.lenses.map((l) => [l.title, ...l.weights].join(" | ")).join("\n") };
    }
    case "summit": return { ...base, body: (g.content as CustomSummit).categories.map((c) => [`# ${c.name}`, ...c.clues.map((cl) => [cl.q, cl.right, ...cl.wrong].join(" | "))].join("\n")).join("\n\n") };
    case "hotair": return { ...base, body: (g.content as CustomHotAir).surveys.map((s) => [s.q, ...s.answers].join(" | ")).join("\n") };
    case "vote": { const v = g.content as CustomVote; return { ...base, ask: v.ask ?? "", body: v.cards.map((c) => [c.prompt, c.a, c.b].join(" | ")).join("\n") }; }
    case "insync": return { ...base, body: (g.content as CustomInSync).pairs.map((p) => `${p.left} | ${p.right}`).join("\n") };
    case "sayless": return { ...base, body: (g.content as CustomSayLess).words.map((w) => (w.par === 3 ? w.name : `${w.name} | ${w.par}`)).join("\n") };
    case "dodge": return { ...base, body: (g.content as CustomDodge).categories.join("\n") };
    case "npat": return { ...base, body: (g.content as CustomNpat).questions.join("\n") };
    case "criteria": { const c = g.content as CustomCriteria; return { ...base, topic: c.topic, body: c.missions.map((m) => [m.title, ...(m.blurb ? [m.blurb] : []), ...m.weights].join(" | ")).join("\n") }; }
  }
}

const join = (xs: string[]) => xs.join("\n");
/** A filled-in example for each kind: "Use the example" loads it, and it shows the line format by doing. */
export const EXAMPLES: Record<CustomKind, EditorFields> = {
  draft: {
    title: "Pizza toppings", description: "Build the perfect pizza.", noun: "Toppings", stats: "Flavour, Crunch, Mess",
    body: join(["Pepperoni | Meat | 92 | 40 | 30", "Bacon | Meat | 90 | 70 | 35", "Ham | Meat | 70 | 20 | 15", "Mushroom | Veg | 65 | 25 | 20", "Olive | Veg | 60 | 30 | 25", "Pineapple | Fruit | 75 | 35 | 60", "Jalapeño | Veg | 80 | 45 | 40", "Onion | Veg | 55 | 60 | 30", "Extra cheese | Dairy | 88 | 10 | 70", "Anchovy | Fish | 50 | 15 | 45"]),
    lenses: join(["Date night | 3 | 0 | 2", "Movie night | 2 | 3 | 0"]),
  },
  summit: {
    title: "Our office", description: "How well do you know the team?",
    body: join(["# Space", "Closest planet to the Sun? | Mercury | Venus | Mars | Earth", "Largest planet? | Jupiter | Saturn | Neptune | Earth", "Planet with the most moons? | Saturn | Jupiter | Mars | Uranus", "Hottest planet? | Venus | Mercury | Mars | Jupiter",
      "# Food", "Main ingredient of guacamole? | Avocado | Pea | Lime | Basil", "Sushi rice is seasoned with? | Vinegar | Milk | Honey | Butter", "Country of origin of feta? | Greece | Italy | Spain | France", "Spice that colours paella? | Saffron | Paprika | Turmeric | Cumin",
      "# Music", "How many strings on a violin? | Four | Five | Six | Three", "Who sang Thriller? | Michael Jackson | Prince | Madonna | Elton John", "A piano has how many keys? | 88 | 76 | 92 | 64", "Instrument of Miles Davis? | Trumpet | Saxophone | Piano | Drums",
      "# Sport", "Players on a soccer team on the field? | Eleven | Ten | Nine | Twelve", "Sport with a shuttlecock? | Badminton | Squash | Tennis | Polo", "How long is a marathon in km? | 42.2 | 40 | 26.2 | 50", "Country that invented judo? | Japan | China | Korea | Brazil"]),
  },
  hotair: {
    title: "Family answers", description: "Name something…",
    body: join(["Name something people do on a Sunday | Sleep in | Brunch | Watch TV | Go to church | Clean", "Name a pizza topping | Pepperoni | Cheese | Mushroom | Sausage", "Name something in a wallet | Cash | Cards | ID | Photos", "Name a reason to be late | Traffic | Overslept | Weather | Lost keys", "Name a pet | Dog | Cat | Fish | Hamster"]),
  },
  vote: {
    title: "Hot takes", description: "Where does the room stand?", ask: "Which side are you on?",
    body: join(["Pineapple on pizza | Fine | Crime", "Socks with sandals | Fine | Crime", "Cereal before milk | Right | Wrong", "Toilet roll over or under | Over | Under", "Replying all to a work email | Fine | Crime", "Texting a voice note | Fine | Crime", "Reclining a plane seat | Fine | Crime", "Ketchup on eggs | Fine | Crime"]),
  },
  insync: {
    title: "Office scale", description: "Where does it sit?",
    body: join(["Cold | Hot", "Cheap | Expensive", "Boring | Exciting", "Easy | Hard", "Quiet | Loud", "Underrated | Overrated", "Normal | Weird", "Healthy | Unhealthy"]),
  },
  sayless: {
    title: "Our words", description: "Things we say a lot.",
    body: join(["Coffee | 2", "Monday", "Deadline", "Spreadsheet", "Lunch | 2", "Meeting", "Printer", "Holiday", "Weekend | 2", "Password", "Laptop", "Calendar", "Elevator", "Parking", "Promotion | 4", "Inbox", "Birthday cake", "Fire drill | 4", "Water cooler", "Keyboard"]),
  },
  dodge: {
    title: "Our lists", description: "Guess the obvious, then dodge it.",
    body: join(["Things in a fridge", "Breakfast foods", "Things at the beach", "Pizza toppings", "Kinds of dogs", "Things in a backpack", "Car brands", "Board games", "Things that are yellow", "Ice cream flavors", "Jobs in a school", "Things in a bathroom"]),
  },
  npat: {
    title: "Office NPAT", description: "One letter, one question, one answer.",
    body: join(["Something in a junk drawer", "Something you'd find on a desk", "A snack from a vending machine", "Something you'd take to a picnic", "A famous painter", "Something that beeps", "A word you'd see on a menu", "Something you'd find in a toolbox"]),
  },
  criteria: {
    title: "Office heroes", description: "Superhero teams for office life.", topic: "superheroes",
    body: join(["Survive the all-hands | Sit still, look smart. | 0 | 3 | 0 | 3 | 0", "Win the bake-off | Fast hands and a cool head. | 1 | 2 | 3 | 0 | 0", "Move the office | Heavy lifting all day. | 3 | 0 | 1 | 2 | 0"]),
  },
};
