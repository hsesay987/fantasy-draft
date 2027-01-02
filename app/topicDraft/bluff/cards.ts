// Stat Bluff's cards. Each is a true fact with a blank: players write believable lies for the blank, then try to find
// the truth among them. Kept light like Punch Line: no politics, religion, bodies, money troubles or private people.
// Every fact was checked against its `src`, and a new one must be too: a wrong truth ruins the round. Ids never change, so
// a room's history keeps them out of a rematch.
import { getCatalog } from "../catalogs";
import { setBluffDecks } from "./source";
import type { BluffCard } from "./types";

/** `src` is an English Wikipedia page name, or a full address. */
type Row = [id: string, text: string, answer: string, src: string, alts?: string[]];
type NumRow = [id: string, text: string, answer: number, src: string, close?: number];

// `alts` also lists other true answers ("Nintendo made toys"), so nobody scores with a lie that isn't one.
const WORDS: Row[] = [
  ["flamingos", "A group of flamingos is called a ___", "flamboyance", "Flamingo", ["stand"]],
  ["crows", "A group of crows is called a ___", "murder", "Crow"],
  ["owls", "A group of owls is called a ___", "parliament", "Owl"],
  ["wombat", "Wombat droppings are shaped like ___", "cubes", "Wombat", ["cube", "little cubes", "dice", "boxes", "squares"]],
  ["unicorn", "The national animal of Scotland is the ___", "unicorn", "National_symbols_of_Scotland"],
  ["nintendo", "Long before video games, Nintendo made ___", "playing cards", "Nintendo", ["cards", "card games", "hanafuda", "hanafuda cards", "toys"]],
  ["tittle", "The dot over a lowercase i is called a ___", "tittle", "Tittle"],
  ["bubble-wrap", "Bubble wrap was first invented to be sold as ___", "wallpaper", "Bubble_Wrap_(brand)", ["textured wallpaper"]],
  ["play-doh", "Play-Doh was first sold as a cleaner for ___", "wallpaper", "Play-Doh", ["walls"]],
  ["aglet", "The plastic tip on a shoelace is called an ___", "aglet", "Aglet", ["aiglet"]],
  ["bananas", "Botanically speaking, bananas are ___", "berries", "Banana", ["berry", "fruit", "fruits"]],
  ["otters", "Sea otters have been filmed holding ___ while they sleep", "hands", "https://www.discovermagazine.com/sea-otters-hold-hands-while-sleeping-and-they-even-cuddle-46115", ["paws", "each other", "each other's hands", "each other's paws"]],
  ["venus", "Venus spins so slowly that one full turn takes longer than its ___", "year", "Venus", ["orbit", "trip around the sun"]],
  ["pringles", "The man who designed the Pringles can had some of his ashes buried in a ___", "Pringles can", "Fredric_J._Baur", ["pringles tube", "can of pringles", "tube of pringles"]],
  ["ketchup", "In the 1830s, an American doctor sold ketchup as a ___", "medicine", "https://www.popsci.com/science/ketchup-history-medicine/", ["pill", "cure", "cure for diarrhea", "remedy", "drug"]],
  ["ming", "Scientists counted the growth rings of a ___ and found it was 507 years old", "clam", "Ming_(clam)", ["quahog", "ocean quahog", "shell", "mollusc", "shellfish"]],
  ["guinea-pig", "In Switzerland it's against the rules to keep just one ___", "guinea pig", "Guinea_pig"],
  ["jiffy", "A \"jiffy\" is an actual unit of ___", "time", "Jiffy_(time)", ["measurement", "measure"]],
  ["potato-head", "Mr. Potato Head was the first toy ever advertised on ___", "TV", "Mr._Potato_Head", ["television", "tv ads", "tele", "the telly"]],
  ["letter-q", "The only letter that isn't in any US state's name is ___", "Q", "https://abc7chicago.com/trivia-letter-that-doesnt-appear-in-any-us-state-name-geography-quiz/2563175/"],
  ["peanuts", "Peanuts aren't nuts. They're ___", "legumes", "Peanut", ["beans", "peas", "seeds"]],
  ["mpemba", "Hot water sometimes freezing faster than cold is called the ___ effect", "Mpemba", "Mpemba_effect"],
  ["m-and-m", "The two M's in M&M's stand for Mars and ___", "Murrie", "M&M's", ["murray", "murrie's"]],
  ["mickey", "The voice of Mickey Mouse married the voice of ___", "Minnie Mouse", "Wayne_Allwine", ["minnie"]],
  ["cleopatra", "Cleopatra lived closer in time to the Moon landing than to the building of the ___", "Great Pyramid", "Cleopatra", ["pyramid", "great pyramid of giza", "great pyramids", "pyramid of giza", "pyramids of giza"]],
  ["oxford", "Oxford University is older than the ___ Empire", "Aztec", "Aztec_Empire", ["inca", "ottoman", "british", "mongol", "russian"]],
  ["nerd", "The word \"nerd\" first appeared in print in a book by ___", "Dr. Seuss", "Nerd", ["seuss", "doctor seuss", "theodor geisel"]],
  ["backrub", "Google's search engine was first called ___", "BackRub", "https://about.google/our-story/", ["back rub"]],
  ["twttr", "Twitter's original name was ___", "twttr", "Twitter"],
  ["ebay", "The first thing ever sold on eBay was a broken ___", "laser pointer", "EBay", ["laser", "laser pen"]],
  ["kleenex", "Kleenex was first sold as a way to take off ___", "cold cream", "Kleenex", ["makeup", "make up", "face cream", "cream"]],
  ["australia", "Australia is wider than the ___", "Moon", "Geography_of_Australia"],
  ["saturn", "Saturn is less dense than ___", "water", "Saturn", ["earth", "jupiter", "other planets", "every other planet"]],
  ["croissant", "The croissant was inspired by a pastry from ___", "Austria", "Croissant", ["vienna"]],
  ["pisa", "The Leaning Tower of Pisa started leaning during ___", "construction", "Leaning_Tower_of_Pisa", ["its construction", "building", "the building of it", "the 12th century", "the middle ages"]],
  ["crocodile", "A crocodile can't stick out its ___", "tongue", "Crocodile"],
  ["butterflies", "Butterflies can taste things with their ___", "feet", "Butterfly", ["foot", "legs", "toes", "proboscis", "mouth"]],
  ["cats", "Cats can't taste anything ___", "sweet", "Cat", ["sugary", "sweetness", "with sugar"]],
  ["penguins", "Hidden under their feathers, penguins have ___", "knees", "https://futurism.com/midnight-musings-do-penguins-have-knees", ["legs", "long legs", "thighs", "skin", "bones"]],
  ["mauna-kea", "Measured from its base under the sea, the tallest mountain on Earth is ___", "Mauna Kea", "Mauna_Kea"],
  ["liberty", "When it was new, the Statue of Liberty was the colour of a ___", "penny", "https://www.nps.gov/stli/faqs.htm", ["copper", "copper penny", "new penny", "copper pot", "copper coin", "coin"]],
  ["samsung", "Before electronics, Samsung sold ___", "dried fish", "Samsung", ["groceries", "noodles", "fish", "food", "vegetables", "sugar", "textiles"]],
  ["lego", "LEGO comes from Danish words that mean ___", "play well", "Lego", ["play good"]],
  ["webcam", "The first webcam was pointed at a ___", "coffee pot", "Trojan_Room_coffee_pot", ["coffee machine", "coffee maker", "coffee"]],
  ["apple-logo", "Apple's very first logo showed ___ sitting under a tree", "Isaac Newton", "Apple_Inc.", ["newton", "sir isaac newton"]],
  ["ostrich", "Of all the animals on land, the ostrich has the biggest ___", "eyes", "Common_ostrich", ["eye", "eyeballs", "eggs"]],
  ["hummingbirds", "Hummingbirds can hover and fly backwards, but they can't ___", "walk", "Hummingbird", ["hop", "run", "walk on the ground", "jump"]],
  ["koalas", "Koalas have ___ that look almost the same as ours, even under a microscope", "fingerprints", "https://www.pbs.org/wgbh/nova/article/koala-fingerprints/", ["prints", "fingers", "finger tips"]],
  ["polar-bear", "Under its white fur, a polar bear's skin is ___", "black", "Polar_bear", ["dark"]],
  ["hawaiian-pizza", "The Hawaiian pizza was invented in ___", "Canada", "Hawaiian_pizza", ["ontario", "chatham"]],
  ["thirteen", "The fear of the number 13 is called ___", "triskaidekaphobia", "Triskaidekaphobia"],
  ["octothorpe", "Hash, pound, hashtag: another name for the # symbol is the ___", "octothorpe", "https://www.dictionary.com/e/octothorpe/", ["octothorp", "hash", "pound", "pound sign", "number sign", "hashtag", "sharp", "crosshatch", "square"]],
  ["watch-pocket", "The tiny pocket inside the front pocket of jeans was made for ___", "pocket watches", "Pocket", ["watches", "watch", "pocket watch"]],
  ["moon-sport", "In 1971, an astronaut on the Moon played ___", "golf", "Alan_Shepard", ["golf balls", "javelin"]],
  ["barcode", "The first item scanned with a barcode was a pack of ___", "Wrigley's gum", "Universal_Product_Code", ["gum", "chewing gum", "juicy fruit", "juicy fruit gum", "wrigleys chewing gum", "wrigley's juicy fruit gum"]],
  ["eiffel", "The Eiffel Tower gets a tiny bit taller in ___", "summer", "https://www.toureiffel.paris/en/news/history-and-culture/why-does-eiffel-tower-change-size", ["hot weather", "heat", "sun", "sunshine", "warm weather"]],
  ["pennybags", "The Monopoly man's name is Rich Uncle ___", "Pennybags", "Rich_Uncle_Pennybags", ["milburn", "milburn pennybags", "moneybags"]],
  ["bees", "Bees can be taught to recognise human ___", "faces", "https://www.scientificamerican.com/article/face-recognition-honeybees/", ["face"]],
  ["scots-snow", "The Scots language has over 400 words for ___", "snow", "https://www.gla.ac.uk/news/archiveofnews/2015/september/headline_424233_en.html"],
  ["stolen-food", "In a worldwide survey of shops, the most stolen food was ___", "cheese", "https://abcnews.com/cheese-popular-item-supermarket-thieves/story?id=14803743"],
  ["microwave", "The microwave oven began when radar equipment melted a ___ in an engineer's pocket", "candy bar", "Percy_Spencer", ["chocolate bar", "chocolate", "peanut bar", "peanut cluster bar", "sweet", "candy", "snack bar", "snack"]],
  ["toothpaste", "Colgate's first toothpaste, in 1873, was sold in a ___", "jar", "Colgate_(toothpaste)", ["glass jar", "pot", "glass"]],
  ["jeans", "The word \"jeans\" comes from the name of the city of ___", "Genoa", "Jeans", ["genova", "genoa italy"]],
  ["puffling", "A baby puffin is called a ___", "puffling", "Puffin"],
  ["joey", "A baby kangaroo is called a ___", "joey", "Kangaroo"],
  ["duck", "In cricket, being out for a \"duck\" means you scored ___", "zero", "Duck_(cricket)", ["nothing", "no runs", "0", "none", "nil", "zero runs", "0 runs"]],
  ["pyramids", "Sudan has more ancient ___ than Egypt", "pyramids", "Nubian_pyramids"],
  ["super-soaker", "The Super Soaker was invented by an engineer who worked for ___", "NASA", "Lonnie_Johnson_(inventor)", ["us air force", "air force", "jet propulsion laboratory", "jpl"]],
  ["golden-gate", "The Golden Gate Bridge is painted a colour called International ___", "Orange", "Golden_Gate_Bridge"],
  ["jumpman", "In his first game, Mario was known as ___", "Jumpman", "Mario", ["jump man", "mr video", "mr. video game"]],
];

const NUMBERS: NumRow[] = [
  ["octopus-hearts", "An octopus has ___ hearts", 3, "Octopus", 0],
  ["spider-eyes", "Most spiders have ___ eyes", 8, "Spider", 0],
  ["speeding", "In 1896, the first driver ever charged with speeding was doing ___ mph", 8, "https://www.guinnessworldrecords.com/world-records/414379-first-person-charged-with-a-speeding-offence", 0],
  ["eiffel-steps", "The Eiffel Tower has ___ steps from the ground to the top", 1665, "https://www.toureiffel.paris/en/faq/spot/how-can-you-walk-eiffel-tower-foot"],
  ["everest", "Mount Everest is about ___ metres tall", 8849, "Mount_Everest"],
  ["beatles", "The Beatles have had ___ UK number-one singles", 18, "https://www.officialcharts.com/chart-news/every-the-beatles-uk-number-1-single-now-and-then/", 0],
  ["super-bowl", "The first Super Bowl was played in ___", 1967, "Super_Bowl_I", 0],
  ["email", "The first email between two computers on a network was sent in ___", 1971, "Ray_Tomlinson", 0],
  ["iphone", "The first iPhone came out in ___", 2007, "IPhone_(1st_generation)", 0],
  ["pac-man", "The perfect Pac-Man score is ___ points", 3333360, "Pac-Man"],
  ["moon", "The Moon is about ___ km from Earth", 384400, "Moon"],
  ["sunlight", "Light from the Sun takes about ___ minutes to reach Earth", 8, "Sunlight", 0],
  ["chess", "A chessboard has ___ squares", 64, "Chessboard", 0],
  ["rubik", "A classic Rubik's Cube has ___ coloured stickers", 54, "Rubik's_Cube", 0],
  ["great-pyramid", "The Great Pyramid of Giza was the tallest structure on Earth for more than ___ years", 3700, "Great_Pyramid_of_Giza"],
  ["mars", "Mars takes ___ hours and 37 minutes to spin once", 24, "Mars", 0],
  ["crown", "The Statue of Liberty's crown has ___ windows", 25, "https://www.nps.gov/stli/planyourvisit/visit-the-crown.htm", 0],
  ["minifigure", "The LEGO minifigure as we know it came out in ___", 1978, "Lego_minifigure", 0],
  ["mario", "Mario first appeared in a game in ___", 1981, "Mario", 0],
  ["honeybee", "A honeybee's wings beat about ___ times a second", 230, "https://www.caltech.edu/news/deciphering-mystery-bee-flight-1075"],
];

const page = (src: string) => (src.startsWith("https://") ? src : `https://en.wikipedia.org/wiki/${src}`);

export const BLUFF_CARDS: BluffCard[] = [
  ...WORDS.map(([id, text, answer, src, alts]): BluffCard => ({ id: `sb:${id}`, text, answer, ...(alts ? { alts } : {}), src: page(src) })),
  ...NUMBERS.map(([id, text, answer, src, close]): BluffCard => ({ id: `sb:n:${id}`, text, answer: String(answer), num: true, ...(close !== undefined ? { close } : {}), src: page(src) })),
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
