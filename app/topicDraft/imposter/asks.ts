// Imposter question mode: everyone answers the same question except the imposter, who gets a different one with the
// same kind of answer. The two questions are picked so honest answers to either land in the same range, so the
// imposter can blend in until the answers are read out next to the real question.

export type AskKind = "number" | "word";
export type AskPair = { id: string; crew: string; odd: string; kind: AskKind };

/** The pool id question mode plays from. It is not a topic, so the topic picker never lists it. */
export const ASK_POOL = "imposter-questions";

const n = (id: string, crew: string, odd: string): AskPair => ({ id, crew, odd, kind: "number" });
const w = (id: string, crew: string, odd: string): AskPair => ({ id, crew, odd, kind: "word" });

export const ASK_PAIRS: AskPair[] = [
  n("n-sleep", "How many hours of sleep do you get on a good night?", "How many hours a day are you on your phone?"),
  n("n-first-phone", "How old were you when you got your first phone?", "How old were you when you had your first crush?"),
  n("n-coffee", "How many cups of coffee or tea do you drink a day?", "How many meals do you eat a day?"),
  n("n-shoes", "How many pairs of shoes do you own?", "How many hoodies do you own?"),
  n("n-cook", "Out of 10, how good a cook are you?", "Out of 10, how good a singer are you?"),
  n("n-countries", "How many countries have you been to?", "How many cities have you lived in?"),
  n("n-routine", "How many minutes does your morning routine take?", "How many minutes is your commute?"),
  n("n-friends", "How many close friends do you have?", "How many cousins do you have?"),
  n("n-concert", "What's the most you'd pay for a concert ticket, in dollars?", "What's the most you'd pay for a pair of sneakers, in dollars?"),
  n("n-retire", "At what age do you want to retire?", "At what age do you think people are happiest?"),
  n("n-unread", "How many unread texts do you have right now?", "How many apps are on your home screen?"),
  n("n-workout", "How many times a week do you work out?", "How many times a week do you eat out?"),
  n("n-messy", "Out of 10, how messy is your room right now?", "Out of 10, how hungry are you right now?"),
  n("n-no-phone", "How many hours could you go without your phone?", "How many hours could you go without eating?"),
  n("n-tabs", "How many tabs are open in your browser right now?", "How many photos did you take last week?"),
  n("n-texted", "How many people have you texted today?", "How many people have you talked to in person today?"),
  n("n-forever-age", "What age would you like to stay forever?", "What age do you feel inside?"),
  n("n-pizza", "How many slices of pizza can you eat in one sitting?", "How many tacos can you eat in one sitting?"),
  n("n-clowns", "Out of 10, how scary are clowns?", "Out of 10, how scary are spiders?"),
  n("n-movies", "How many movies did you watch last month?", "How many books have you read this year?"),
  n("n-burger", "How many dollars is a fair price for a burger?", "How many dollars would you tip on a $50 meal?"),
  n("n-kids", "How many kids do you want (or have)?", "How many pets do you want (or have)?"),
  n("n-tv", "How many hours of TV do you watch a week?", "How many hours of music do you listen to a week?"),
  n("n-alarms", "How many alarms do you set in the morning?", "How many times do you hit snooze?"),
  n("n-secrets", "Out of 10, how good are you at keeping secrets?", "Out of 10, how good are you at lying?"),
  n("n-oldest-friend", "How many years have you known your oldest friend?", "How many years have you lived where you live now?"),
  n("n-group-chats", "How many group chats are you in?", "How many streaming services do you pay for?"),
  n("n-weather", "What's the hottest temperature (°F) you'd still call nice weather?", "What temperature (°F) do you keep your home at?"),
  n("n-pushups", "How many push-ups can you do in a row?", "How many hot dogs could you eat in ten minutes?"),
  n("n-dance", "Out of 10, how good a dancer are you?", "Out of 10, how good are you at parallel parking?"),
  w("w-pizza", "What's the best pizza topping?", "What's the best taco filling?"),
  w("w-dinner", "Name a celebrity you'd want to have dinner with.", "Name a celebrity you'd want to be stuck in an elevator with."),
  w("w-karaoke", "What's your go-to karaoke song?", "What song do you play when you're sad?"),
  w("w-pet", "What's the best animal to have as a pet?", "What animal would you be?"),
  w("w-move", "Which city would you move to tomorrow?", "Which city would you visit for a weekend?"),
  w("w-chore", "What's the worst chore?", "What's the worst part of your day?"),
  w("w-every-day", "Name a food you could eat every day.", "Name a food you'd bring to a potluck."),
  w("w-fast-food", "What's the best fast food chain?", "Where would you go on a cheap first date?"),
  w("w-day", "What's the best day of the week?", "What day of the week do you feel most tired?"),
  w("w-superpower", "What's the best superpower?", "What's the most useless superpower?"),
  w("w-sport", "Name a sport you'd be good at.", "Name a sport you'd hate to play."),
  w("w-breakfast", "What's the best breakfast food?", "What's the best late-night snack?"),
  w("w-color", "What color matches your personality?", "What color is your favorite outfit?"),
  w("w-movie", "Name a movie everyone should see.", "Name a movie you fell asleep during."),
  w("w-party-drink", "What's the best drink at a party?", "What drink do you order on a first date?"),
  w("w-island", "Name something you'd take to a desert island.", "Name something you always carry with you."),
  w("w-overrated", "What's the most overrated food?", "What's a food you secretly love?"),
  w("w-game", "What's the best board or card game?", "What game starts the most fights?"),
  w("w-lookalike", "Name a famous person you look like.", "Name a famous person who should play you in a movie."),
  w("w-ice-cream", "What's the best ice cream flavor?", "What's the best candy?"),
  w("w-job", "Name a job you'd be great at.", "Name a job you wanted as a kid."),
  w("w-sunday", "What's the best way to spend a Sunday?", "What's the best thing to do on a rainy day?"),
  w("w-lottery", "What's the first thing you'd buy if you won the lottery?", "What do you want for your birthday?"),
  w("w-sound", "What's the most annoying sound?", "What sound reminds you of home?"),
  w("w-app", "Name an app you can't live without.", "Name an app you'd delete first."),
  w("w-cereal", "What's the best cereal?", "What's the best chip flavor?"),
  w("w-show", "Name a TV show you'd binge again.", "Name a TV show you'd want to live in."),
  w("w-scary-animal", "What's the scariest animal?", "What animal would win any fight?"),
  w("w-smell", "What's the best smell?", "What smell reminds you of being a kid?"),
  w("w-trip", "Where would you go on a honeymoon?", "Where would you go on a road trip?"),
];

export const askPairOf = (id: string): AskPair | undefined => ASK_PAIRS.find((p) => p.id === id);

/** The longest word answer kept. */
export const ASK_WORD_MAX = 30;
/** Number answers stay within this, so nobody fills the screen with digits. */
export const ASK_NUMBER_MAX = 1_000_000;

/**
 * An answer as it is stored, or null when it can't be one. A number answer is a plain number (commas and spaces
 * dropped, at most two decimals); a word answer is a short line of text.
 */
export function cleanAnswer(kind: AskKind, raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (kind === "word") return t.slice(0, ASK_WORD_MAX).trim();
  const num = t.replace(/[,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(num)) return null;
  const v = Number(num);
  if (!Number.isFinite(v) || Math.abs(v) > ASK_NUMBER_MAX) return null;
  return String(Math.round(v * 100) / 100);
}
