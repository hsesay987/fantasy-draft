// Stat Bluff's cards. Each is a true fact with a blank: players write believable lies for the blank, then try to find
// the truth among them. Kept light like Punch Line: no politics, religion, bodies, money troubles or private people.
// Every fact here must be checked against a source before launch: a wrong truth ruins the round. Ids never change, so a
// room's history keeps them out of a rematch.
import { getCatalog } from "../catalogs";
import { setBluffDecks } from "./source";
import type { BluffCard } from "./types";

type Row = [text: string, answer: string, alts?: string[]];
type NumRow = [text: string, answer: number, close?: number];

const WORDS: Row[] = [
  ["A group of flamingos is called a ___", "flamboyance"],
  ["A group of crows is called a ___", "murder"],
  ["A group of owls is called a ___", "parliament"],
  ["Wombat droppings are shaped like ___", "cubes", ["cube", "a cube", "little cubes"]],
  ["The national animal of Scotland is the ___", "unicorn"],
  ["Before video games, Nintendo made ___", "playing cards", ["cards", "card games", "hanafuda"]],
  ["The dot over a lowercase i is called a ___", "tittle"],
  ["Bubble wrap was first invented to be sold as ___", "wallpaper"],
  ["Play-Doh was first sold as a cleaner for ___", "wallpaper"],
  ["A shrimp's heart is in its ___", "head"],
  ["The plastic tip on a shoelace is called an ___", "aglet"],
  ["Botanically speaking, bananas are ___", "berries", ["berry", "a berry"]],
  ["Sea otters hold ___ while they sleep so they don't drift apart", "hands", ["paws"]],
  ["A day on Venus is longer than a ___ on Venus", "year"],
  ["The man who designed the Pringles can had some of his ashes buried in a ___", "Pringles can", ["pringles tube", "can of pringles"]],
  ["In the 1830s, ketchup was sold as a ___", "medicine", ["medicine pill", "pills", "cure"]],
  ["The oldest animal ever found was a 507-year-old ___", "clam", ["quahog", "ocean quahog"]],
  ["In Switzerland it's against the rules to keep just one ___", "guinea pig"],
  ["A \"jiffy\" is an actual unit of ___", "time"],
  ["Mr. Potato Head was the first toy ever advertised on ___", "TV", ["television"]],
  ["The only letter that isn't in any US state's name is ___", "Q"],
  ["Peanuts aren't nuts. They're ___", "legumes", ["legume", "beans", "a bean"]],
  ["Sharks have been around longer than ___", "trees"],
  ["Hot water sometimes freezing faster than cold is called the ___ effect", "Mpemba"],
  ["The two M's in M&M's stand for Mars and ___", "Murrie"],
  ["The voice of Mickey Mouse married the voice of ___", "Minnie Mouse", ["minnie"]],
  ["Cleopatra lived closer in time to the Moon landing than to the building of the ___", "Great Pyramid", ["pyramids", "great pyramid of giza", "pyramid of giza"]],
  ["Oxford University is older than the ___ Empire", "Aztec"],
  ["The word \"nerd\" first appeared in print in a book by ___", "Dr. Seuss", ["seuss", "doctor seuss"]],
  ["Google's original name was ___", "BackRub", ["back rub"]],
  ["Twitter's original name was ___", "twttr"],
  ["The first thing ever sold on eBay was a broken ___", "laser pointer"],
  ["Kleenex was first sold as a way to take off ___", "makeup", ["make up", "cold cream"]],
  ["A blue whale's heart is about the size of a ___", "small car", ["car"]],
  ["Australia is wider than the ___", "Moon"],
  ["Saturn is light enough that it would float in a giant ___", "bathtub", ["bath", "pool", "water"]],
  ["Lobster used to be so cheap it was served to ___", "prisoners", ["prison inmates", "inmates"]],
  ["The croissant first came from ___", "Austria", ["vienna"]],
  ["The Leaning Tower of Pisa started leaning during ___", "construction", ["its construction", "building"]],
  ["A sloth can hold its breath longer than a ___", "dolphin"],
  ["A crocodile can't stick out its ___", "tongue"],
  ["Butterflies taste things with their ___", "feet", ["foot", "legs"]],
  ["Cats can't taste anything ___", "sweet", ["sugary", "sweetness"]],
  ["Hidden under their feathers, penguins have ___", "knees"],
  ["Measured from base to peak, the tallest mountain on Earth is ___", "Mauna Kea"],
  ["Russia has more surface area than the planet ___", "Pluto"],
  ["When it was new, the Statue of Liberty was the colour of a shiny ___", "penny", ["copper", "copper penny"]],
  ["Before electronics, Samsung sold ___", "dried fish", ["groceries", "noodles", "fish"]],
  ["LEGO comes from Danish words that mean ___", "play well"],
  ["The first webcam was pointed at a ___", "coffee pot", ["coffee machine", "coffee maker"]],
  ["Apple's very first logo showed ___ sitting under a tree", "Isaac Newton", ["newton"]],
  ["An ostrich's eye is bigger than its ___", "brain"],
  ["Hummingbirds can hover and fly backwards, but they can't ___", "walk", ["hop"]],
  ["Koalas have fingerprints so close to ours they could confuse a ___", "crime scene", ["detective", "police", "forensics"]],
  ["Under its white fur, a polar bear's skin is ___", "black"],
  ["The Hawaiian pizza was invented in ___", "Canada"],
  ["The fear of the number 13 is called ___", "triskaidekaphobia"],
  ["The hashtag symbol's official name is the ___", "octothorpe", ["octothorp"]],
  ["The tiny pocket inside the front pocket of jeans was made for ___", "pocket watches", ["watches", "a watch", "a pocket watch"]],
  ["Golf is one of only two sports ever played on the ___", "Moon"],
  ["The first item scanned with a barcode was a pack of ___", "Wrigley's gum", ["gum", "chewing gum", "juicy fruit gum", "wrigleys gum"]],
  ["The Eiffel Tower gets about 15 cm taller in ___", "summer", ["the summer", "hot weather"]],
  ["Honey sealed in ancient Egyptian tombs was found still ___", "edible", ["good to eat", "eatable"]],
  ["The first Hollywood film to show a toilet flushing was ___", "Psycho"],
  ["The Monopoly man's name is Rich Uncle ___", "Pennybags"],
  ["Pteronophobia is the fear of being tickled by ___", "feathers", ["a feather"]],
  ["Bees can recognise human ___", "faces"],
  ["Scotland has over 400 words for ___", "snow"],
  ["The world's most-stolen food is said to be ___", "cheese"],
  ["Ancient Egyptians slept on pillows made of ___", "stone", ["stones", "rock"]],
  ["The inventor of the microwave found it when radar melted a ___ in his pocket", "chocolate bar", ["candy bar", "chocolate"]],
  ["Before toothpaste tubes, toothpaste came in ___", "jars", ["a jar", "tins"]],
  ["\"Jeans\" were named after the city of ___", "Genoa"],
  ["A baby puffin is called a ___", "puffling"],
  ["A baby kangaroo is called a ___", "joey"],
  ["In cricket, being out for a \"duck\" means you scored ___", "zero", ["nothing", "no runs", "0", "none"]],
];

const NUMBERS: NumRow[] = [
  ["An octopus has ___ hearts", 3, 0],
  ["Most spiders have ___ eyes", 8, 0],
  ["In 1896 the first speeding ticket was for going ___ mph", 8, 0],
  ["The Eiffel Tower has about ___ steps to the top", 1665],
  ["Mount Everest is ___ metres tall", 8849],
  ["The Beatles had ___ UK number-one singles", 17, 0],
  ["The first Super Bowl was played in ___", 1967, 0],
  ["The first email was sent in ___", 1971, 0],
  ["The first iPhone came out in ___", 2007, 0],
  ["The perfect Pac-Man score is ___ points", 3333360],
  ["The Moon is about ___ km from Earth", 384400],
  ["Light from the Sun takes about ___ minutes to reach Earth", 8, 0],
  ["A game of chess has ___ squares on the board", 64, 0],
  ["A standard Rubik's Cube has ___ coloured stickers", 54, 0],
  ["The Great Pyramid of Giza was the tallest building on Earth for about ___ years", 3800],
  ["A day on Mars lasts ___ hours and 37 minutes", 24, 0],
  ["The Statue of Liberty's crown has ___ windows", 25, 0],
  ["The first LEGO minifigure came out in ___", 1978, 0],
  ["Mario first appeared in a game in ___", 1981, 0],
  ["A honeybee's wings beat about ___ times a second", 230],
];

const pad = (n: number) => String(n).padStart(3, "0");

export const BLUFF_CARDS: BluffCard[] = [
  ...WORDS.map(([text, answer, alts], i): BluffCard => ({ id: `sb:w${pad(i + 1)}`, text, answer, ...(alts ? { alts } : {}) })),
  ...NUMBERS.map(([text, answer, close], i): BluffCard => ({ id: `sb:n${pad(i + 1)}`, text, answer: String(answer), num: true, ...(close !== undefined ? { close } : {}) })),
];

type NbaFacts = { heightIn?: number; from?: number; to?: number; allStar?: number; peak?: { season?: string; ppg?: number } };

/** Our All-Star picks run to the 2023-24 season, so a player still on a team after it may have more by now. */
const ALL_STAR_TO = 2024;
/** The last season our scoring numbers cover from start to finish, by the year it started. */
const LAST_FULL_SEASON = 2024;
/** Players who spent seasons in the ABA: their first season and All-Star picks here mix both leagues. */
const ABA = new Set(["julius-erving", "moses-malone", "artis-gilmore", "rick-barry", "george-gervin", "dan-issel", "billy-cunningham", "zelmo-beaty", "cliff-hagan", "bobby-jones", "spencer-haywood", "george-mcginnis", "louie-dampier", "connie-hawkins"]);

/** Number cards from the NBA catalog's real facts: rookie year, All-Star picks, height, and a standout season's scoring. */
export function sportsCards(): BluffCard[] {
  const out: BluffCard[] = [];
  for (const p of getCatalog("nba")) {
    const f = (p as { facts?: NbaFacts }).facts;
    if (!f) continue;
    const id = (k: string) => `sb:nba:${p.id}:${k}`, aba = ABA.has(p.id);
    if (f.from && !aba) out.push({ id: id("from"), text: `${p.name}'s first NBA season started in ___`, answer: String(f.from), num: true, close: 0 });
    if (f.allStar && f.allStar >= 3 && !aba && f.to && f.to <= ALL_STAR_TO) out.push({ id: id("as"), text: `${p.name} was picked for ___ All-Star Games`, answer: String(f.allStar), num: true, close: 0 });
    if (f.heightIn) out.push({ id: id("ht"), text: `${p.name} was listed at ___ inches tall`, answer: String(f.heightIn), num: true, close: 0 });
    if (f.peak?.ppg && f.peak.ppg >= 10 && Number(f.peak.season?.slice(0, 4)) <= LAST_FULL_SEASON) out.push({ id: id("ppg"), text: `In ${f.peak.season}, ${p.name} scored ___ points a game`, answer: String(f.peak.ppg), num: true });
  }
  return out;
}

setBluffDecks({ written: BLUFF_CARDS, sports: sportsCards });
