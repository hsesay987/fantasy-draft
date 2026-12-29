#!/usr/bin/env node
// Builds app/topicDraft/swap/words.ts for Letter Swap: the accepted words, the everyday words puzzles are made from, and
// the fixed list of daily pairs. Run: node scripts/buildSwapWords.mjs <folder>
// where <folder> holds the unpacked archives: scowl/scowl-2020.12.07/ (SCOWL) and 12dicts/ (12dicts 6.0.2).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const folder = process.argv[2];
if (!folder) { console.error("usage: node scripts/buildSwapWords.mjs <folder with scowl/ and 12dicts/>"); process.exit(1); }
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../app/topicDraft/swap/words.ts");
const list = (s) => s.trim().split(/\s+/);

/** Everyday enough by the lists, but rude, archaic or British-only: accepted as a step, never shown in a puzzle. */
const STRIKE = list(`aeon alga anal anon anus ares baud bras bums bung buts butt calk cant cock coke cosy crap damn dike dope duff fogy gays geld gore gory hart hell hick hobo hoes hove hump jell kerb kink knob lath lewd lust mans matt mews mien muff nigh nips nude offs oral orgy ovum peon peps poop pram puke puss rape ruff saki sexy sics slag slut smut sods suck tart teat thee thou tits tyre unto wees wont`);
/** Slurs and swears: refused like any non-word. Keep in step with words.test.ts. */
const BLOCK = list(`fuck shit cunt twat cock dick tits slut dyke fags spic spik kike gook coon jism jizz cums porn homo paki wank chav mick spaz poof japs wops wogs yids dago gyps jews nazi rape piss smut turd arse pube boob dong clit milf perv shat frig gimp`);
/** Well-known words the smaller lists miss. */
const EXTRA = list(`aero brut chez dada deco fado frag juju juke kava koan kudo luxe mako mana oryx pogo soba tiki updo yawp ziti zonk cuke`);

/** Everyday groups: a daily pair is two words from one of these, or one of the RELATED pairs. */
const GROUPS = {
  "animals": "bear lion wolf deer frog fish bird duck goat lamb mule seal swan toad crab moth wasp worm hare mole mink calf colt foal hawk crow dove gull wren lark kiwi puma newt slug flea gnat boar bull pony mare stag fawn tuna carp pike clam lynx ibex",
  "food": "cake milk rice corn meat beef pork soup salt plum pear lime kiwi bean beet kale leek taco tuna loaf buns pies mint sage dill herb okra yams peas nuts figs date veal lamb stew chop roll meal menu dish bowl soda wine brew malt yolk eggs curd tofu cola feta whey",
  "kitchen": "bake boil cook chef dish bowl cups mugs fork oven pans pots stew chop peel pour",
  "weather": "rain snow hail wind mist heat cold warm calm gale haze smog cool damp gust thaw iced",
  "body": "hand foot head nose knee shin chin neck back hair skin bone lips eyes arms legs toes heel palm brow lung vein limb hips ribs face nail fist jaws ears nape calf sole",
  "home": "door wall roof sofa lamp sink bath desk oven room yard gate bell lock keys tile rugs mats beds hall shed barn home loft pool lawn path step sill pane vase bowl soap wash dust",
  "nature": "tree leaf moss fern rose lily seed root bush vine wood sand rock lake pond hill cave dune reef tide wave foam surf pine palm oaks elms twig bark stem bulb weed soil peat clay dirt peak glen moon star lava pool gulf isle land seas cove",
  "sport": "golf ball game goal team race swim jump kick pass shot ring bike skis polo judo puck putt dive surf sail club bats card dice play wins lose loss walk hike trek yoga gyms spin roll move beat fans",
  "music": "band song tune drum horn harp bass beat note sing play lute alto solo duet trio hymn aria jazz rock folk punk disc tape gong bell oboe tuba keys clef raps soul gigs tour fans amps echo loud soft tone",
  "colors": "blue pink gold gray jade navy rose ruby teal plum rust sand lime mint dark pale neon opal onyx snow coal milk wine lava sage moss",
  "time": "dawn dusk noon week year hour date time days past next soon late span wait stop",
  "clothes": "coat belt boot shoe sock hats caps vest gown robe cape lace silk wool mask ring ties kilt toga sari garb suit knit cuff heel sole wigs bows bead pins mitt",
  "travel": "road ship boat taxi tram rail jeep bike tour trek fare fuel park lane maps flag port dock pier camp tent hike sail",
};
/** Opposites and partners, "start target". */
const RELATED = `cold warm|fast slow|rich poor|love hate|give take|push pull|open shut|lose find|wild tame|soft hard|easy hard|more less|east west|sink swim|sick well|live dead|work play|rise fall|gain loss|fact myth|calm rage|calm busy|huge tiny|fair foul|kind mean|nice mean|wise fool|safe risk|hope fear|king pawn|lady lord|mama papa|hero thug|full void|full bare|wake rest|true fake|real fake|bold meek|loud mute|loud soft|loud hush|neat mess|tidy mess|warm cool|flat hill|rise sink|save lose|wins loss|pass fail|stay move|stop move|slow zoom|walk ride|hide show|hide seek|mild wild|dawn dusk|land seas|land lake|fire cool|fire snow|fire rain|fire iced|heat cold|heat snow|snow sand|rain dust|head tail|wind calm|lion bear|moon star|kiss hugs|door lock|hand foot|ruby gold|ship dock|milk cake|bird nest|fish boat|cats dogs|wolf lamb|duck pond|bees hive|cake pies|salt pepper|boat sail|book read|word play|lock keys|seed tree|tree leaf|fish swim|bird wing|bell ring|card deck|rain wets|mice cats|frog pond|crab sand|lamb wool|corn farm|gold mine|ring gold|pen ink|fork food|bake cake|cook meal|team game|golf ball|kick goal|song sing|band tour|beat drum|harp tune|game over|cash card|coin bank|debt paid|rent home|home town|town city|city road|road trip|shoe sock|coat warm|silk soft|wool knit|dusk dark|dawn sung|moon tide|star glow|nose rose|face mask|lips kiss|toes feet|hair comb|knee bend|wish come|hate love|mind body|soul body|life time|good luck|luck fate|fame star|hero save|king rule|lord land|maid made|wise sage|fool joke|joke funny|play time|time work|work desk|desk lamp|lamp glow|glow worm|worm hole|hole golf|cold feet|warm hand|ice cold|rock roll|roll dice|dice game|pain gain|sore foot|sick bed|bath soap|soap suds|mild heat|bold move|sure shot|last word|fast food|slow cook|wild card|tame lion|kind word|hard work|soft rock|deep blue|dark side|pale moon|gold star|blue moon|pink rose|lime pear|plum wine|corn cobs|bean soup|beef stew|pork chop|rice cake|salt seas|mint leaf|sage herb|dill seed|fern moss|moss rock|reef fish|surf wave|tide pool|sand dune|lake shore|pond frog|hill top|cave bear|dune sand`.split("|");
/** Pairs that pass the tests but read badly together. */
const REJECT_PAIRS = new Set(list(`
  rain-wets maid-made wish-come full-bare time-work herb-date rice-herb rice-tuna milk-taco hair-palm
`));

const WORD = /^[a-z]{4}$/;
const read = (p) => fs.readFileSync(path.join(folder, p), "latin1").split(/\r?\n/).map((l) => l.trim());
function scowl(max) {
  const dir = "scowl/scowl-2020.12.07/final", out = new Set();
  for (const name of fs.readdirSync(path.join(folder, dir))) {
    const m = /^(english|american|british|british_z|canadian|australian|variant_1)-words\.(\d+)$/.exec(name);
    if (m && Number(m[2]) <= max) for (const w of read(`${dir}/${name}`)) if (WORD.test(w)) out.add(w);
  }
  return out;
}
/** 12dicts marks some words with trailing signs ("cats%"). */
const dicts = (rel) => new Set(read(`12dicts/${rel}`).map((w) => w.replace(/[^a-z]+$/, "")).filter((w) => WORD.test(w)));

const s35 = scowl(35), s60 = scowl(60), s70 = scowl(70);
const game = dicts("International/3of6game.txt"), inf = dicts("American/2of12inf.txt"), esl = dicts("American/3esl.txt");
const accepted = new Set([...s60, ...game, ...inf, ...EXTRA.filter((w) => s70.has(w))].filter((w) => !BLOCK.includes(w)));
const puzzle = new Set([...s35].filter((w) => game.has(w) && inf.has(w) && accepted.has(w) && !STRIKE.includes(w)));
const ends = new Set([...puzzle].filter((w) => esl.has(w)));

const AZ = "abcdefghijklmnopqrstuvwxyz";
function graph(words) {
  const g = new Map();
  for (const w of words) {
    const near = [];
    for (let i = 0; i < 4; i++) for (const c of AZ) { const v = w.slice(0, i) + c + w.slice(i + 1); if (v !== w && words.has(v)) near.push(v); }
    g.set(w, near);
  }
  return g;
}
const gA = graph(accepted), gP = graph(puzzle);
function distances(g, from) {
  const d = new Map([[from, 0]]), ways = new Map([[from, 1]]), q = [from];
  for (const u of q) for (const v of g.get(u)) {
    if (!d.has(v)) { d.set(v, d.get(u) + 1); ways.set(v, ways.get(u)); q.push(v); }
    else if (d.get(v) === d.get(u) + 1) ways.set(v, ways.get(v) + ways.get(u));
  }
  return { d, ways };
}
const memo = new Map();
const from = (w) => memo.get(w) ?? memo.set(w, { a: distances(gA, w), p: distances(gP, w) }).get(w);

/** A pair is fair when its best is 4 to 6 on everyday words, rare words can't beat it, and neither end is a dead end. */
const good = [], seen = new Set();
function consider(a, b, kind) {
  const key = [a, b].sort().join("-");
  if (a === b || seen.has(key) || REJECT_PAIRS.has(`${a}-${b}`) || !puzzle.has(a) || !puzzle.has(b)) return;
  seen.add(key);
  const f = from(a), n = f.p.d.get(b);
  if (n >= 4 && n <= 6 && f.a.d.get(b) === n && Math.min(gP.get(a).length, gP.get(b).length) >= 2) good.push({ kind, a, b, n, ways: f.p.ways.get(b) });
}
for (const p of RELATED) { const [a, b] = p.split(" "); consider(a, b, "related"); }
for (const [name, words] of Object.entries(GROUPS)) {
  const ws = [...new Set(list(words))];
  ws.forEach((a, i) => ws.slice(i + 1).forEach((b) => consider(a, b, name)));
}

let seed = 20261223;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffle = (xs) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** The daily order: cold to warm first, a related pair about every fourth day, groups in turn, and no word too often. */
const GAP = 21, CAP = 3, MIX = { 4: 0.4, 5: 0.4, 6: 0.2 };
const days = [], uses = new Map(), last = new Map(), lengths = { 4: 0, 5: 0, 6: 0 };
const fits = (p) => [p.a, p.b].every((w) => (uses.get(w) ?? 0) < CAP && days.length - (last.get(w) ?? -999) >= GAP);
function take(pool, p) {
  pool.splice(pool.indexOf(p), 1);
  for (const w of [p.a, p.b]) { uses.set(w, (uses.get(w) ?? 0) + 1); last.set(w, days.length); }
  lengths[p.n]++; days.push(p);
}
const related = shuffle(good.filter((p) => p.kind === "related"));
const pools = Object.keys(GROUPS).sort().map((k) => shuffle(good.filter((p) => p.kind === k && p.ways >= 2)));
take(related, related.find((p) => p.a === "cold" && p.b === "warm"));
for (let turn = 0; ; ) {
  const want = [4, 5, 6].sort((x, y) => (lengths[x] / days.length - MIX[x]) - (lengths[y] / days.length - MIX[y]))[0];
  const pickFrom = (pool) => pool.find((p) => fits(p) && p.n === want) ?? pool.find(fits);
  let pool = days.length % 4 === 0 ? related : null, p = pool && pickFrom(pool);
  for (let k = 0; !p && k < pools.length; k++) {
    pool = pools[(turn + k) % pools.length]; p = pickFrom(pool);
    if (p) turn = (turn + k + 1) % pools.length;
  }
  if (!p) break;
  take(pool, p);
}

const text = (set) => [...set].sort().join(" ");
fs.writeFileSync(OUT, `// GENERATED by scripts/buildSwapWords.mjs from SCOWL and 12dicts. Do not edit. Terms: WORDS-LICENSE.md
/** Every word a step may use. */
export const ACCEPTED = "${text(accepted)}";
/** Everyday words: starts, targets and the best ladders shown. */
export const PUZZLE = "${text(puzzle)}";
/** Base words (no plurals) that practice may start or end on. */
export const ENDS = "${text(ends)}";
/** One pair a day, walked from day 1. */
export const DAILY: [string, string][] = "${days.map((p) => `${p.a}-${p.b}`).join(" ")}".split(" ").map((p) => p.split("-") as [string, string]);
`);
console.log(`accepted ${accepted.size}, puzzle ${puzzle.size}, ends ${ends.size}, days ${days.length}`, lengths, `related ${days.filter((p) => p.kind === "related").length}`);
if (process.argv.includes("--pairs")) for (const k of ["related", ...Object.keys(GROUPS)]) console.log(`${k}: ${days.filter((p) => p.kind === k).map((p) => `${p.a}-${p.b}`).join(" ")}`);
