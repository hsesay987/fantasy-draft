// What kind of event a draft story is: a basketball game for NBA, a match for football, a cook-off for food, and so
// on, shaped by the mission. Each frame gives the narrator's voice, the beat labels and the settings to draw from.
import { FAMILY_OF } from "../shared/topicDraft/stats";

export type StoryFrame = {
  /** What the story is, in a line the prompt uses: "an NBA game". */
  event: string;
  /** Who tells it. */
  narrator: string;
  /** What each pick brings to the story (moves, plays, signature dishes...). */
  signature: string;
  /** Head-to-head moments, in this event's words. */
  matchups: string;
  /** Example beat labels, in order. */
  labels: string[];
  settings: string[];
  conditions: string[];
  twists: string[];
  /** Fights allowed (only the action frames). */
  combat: boolean;
};

const ACTION: StoryFrame = {
  event: "an action showdown built around the mission",
  narrator: "a hype action commentator",
  signature: "signature moves, powers, weapons and fighting styles, named",
  matchups: "head-to-head duels between characters from opposite teams",
  labels: ["Opening Bell", "First Blood", "Momentum Swing", "The Scare", "Turning Point", "Final Blow"],
  settings: [
    "a fog-bound harbor at midnight", "a collapsing space station", "a desert canyon at high noon", "a flooded subway system",
    "a frozen mountain pass", "a neon city rooftop in the rain", "an abandoned theme park", "a jungle temple at dusk",
    "a sinking cruise ship", "a volcanic island", "a haunted opera house", "a stadium during a blackout",
    "a floating sky fortress", "a sandstorm-swept oil rig", "a medieval castle under siege", "a hall of mirrors",
    "a train racing across a bridge", "an underwater research base", "a city during a solar eclipse", "a skyscraper under construction",
  ],
  conditions: ["thick fog", "a thunderstorm", "a total blackout", "blinding sun", "a blizzard", "an earthquake mid-fight", "a ticking clock", "a crowd of millions watching", "zero gravity for one minute", "rising floodwater"],
  twists: ["a surprise ambush", "a decoy that buys a few seconds", "a last-second comeback attempt", "a plan that falls apart mid-move", "a trap that springs early", "a hidden weakness exposed", "a power outage at the worst moment", "a sudden change of terrain", "a bluff that almost works"],
  combat: true,
};

const FRAMES: Record<string, StoryFrame> = {
  basketball: {
    event: "an NBA game, five on five, played to the final buzzer",
    narrator: "an NBA play-by-play announcer",
    signature: "each player's own real signature moves and plays, the ones that player is actually famous for, named",
    matchups: "one-on-one matchups and defensive assignments between players from opposite teams",
    labels: ["Tip-Off", "First Quarter", "Second Quarter", "Halftime Adjustments", "Third Quarter", "Clutch Time", "Final Buzzer"],
    settings: ["Game 7 of the NBA Finals at Madison Square Garden", "a sold-out Christmas Day game", "an outdoor court at Rucker Park", "the All-Star Game in a packed arena", "an Olympic gold medal game", "a playoff game in a hostile road arena", "the old Boston Garden with its dead spots", "a Western Conference Finals Game 6"],
    conditions: ["a deafening home crowd", "foul trouble for a star", "a broken shot clock", "a hot shooting night", "a slow, physical grind", "a ref who lets them play"],
    twists: ["a buzzer-beater attempt", "a star tweaking an ankle and playing through it", "a 20-point comeback", "a technical foul that swings momentum", "a bench player catching fire", "a defensive switch that changes everything"],
    combat: false,
  },
  football: {
    event: "a football (soccer) match, eleven on eleven, to the final whistle",
    narrator: "a football match commentator",
    signature: "each player's own real trademark skills, the ones that player is actually famous for, named",
    matchups: "duels between players from opposite teams: winger against full-back, striker against centre-back",
    labels: ["Kick-Off", "Early Pressure", "First Goal", "Half-Time", "Second Half", "Stoppage Time", "Final Whistle"],
    settings: ["a World Cup final at the Maracanã", "a Champions League night at the Bernabéu", "a rain-soaked derby at Anfield", "a cup final at Wembley", "a summer friendly in a packed stadium", "a title decider on the last day of the season"],
    conditions: ["driving rain", "a heavy pitch", "a hostile away crowd", "a scorching afternoon", "a strict referee", "VAR checking everything"],
    twists: ["a penalty call", "a red card", "a goal-line clearance", "an injury-time equaliser", "a substitute who changes the game", "a disallowed goal"],
    combat: false,
  },
  gridiron: {
    event: "an NFL game, eleven on eleven, played to the final whistle",
    narrator: "an NFL play-by-play announcer",
    signature: "each player's own real signature plays, routes, runs and hits, the ones that player is actually famous for, named",
    matchups: "matchups between players from opposite teams: receiver against cornerback, pass rusher against quarterback",
    labels: ["Kickoff", "First Quarter", "Second Quarter", "Halftime Adjustments", "Third Quarter", "Two-Minute Drill", "Final Whistle"],
    settings: ["the Super Bowl under the lights", "a frozen playoff game at Lambeau Field", "Thanksgiving in Detroit", "a Monday Night Football rivalry game", "a deafening night in Seattle", "a snow game in Buffalo"],
    conditions: ["swirling wind", "a frozen field", "a hostile road crowd", "a soaked ball", "a strict crew calling every hold", "a sweltering September afternoon"],
    twists: ["a pick-six", "a fourth-down gamble", "a strip-sack", "a Hail Mary", "a blocked field goal", "a goal-line stand"],
    combat: false,
  },
  teams: {
    event: "a season-long contest between franchises, built around the mission",
    narrator: "a sports-radio host",
    signature: "each team's real history: titles, legends, rivalries, home grounds and famous moments, named",
    matchups: "head-to-head moments between teams from opposite sides: rivalries, title races and fan battles",
    labels: ["Opening Day", "Early Season", "The Midseason Table", "The Scare", "Title Race", "Final Day"],
    settings: ["a packed derby day", "a cup final", "the trade deadline", "a championship parade", "a rebuild year", "opening night"],
    conditions: ["an injury crisis", "a new coach", "sky-high expectations", "a hostile road trip"],
    twists: ["a blockbuster signing", "a late-season collapse", "an unbeaten run", "a rival's shock win"],
    combat: false,
  },
  desserts: {
    event: "a baking and dessert competition, team against team, judged at the end",
    narrator: "a baking-show host",
    signature: "each dessert's real ingredients, techniques, origins and textures, named",
    matchups: "head-to-head tastings between desserts from opposite teams",
    labels: ["Ovens On", "First Bake", "The Showstopper", "The Scare", "Judges' Table", "Final Verdict"],
    settings: ["a marquee in an English garden", "a Paris pâtisserie", "a summer fair", "a wedding cake tasting", "a night market dessert stall", "a birthday party"],
    conditions: ["a sweltering tent", "a temperamental oven", "melting ice cream", "a missing whisk"],
    twists: ["a collapsed soufflé", "a burnt caramel rescued", "a judge's surprise favourite", "a last-minute decoration"],
    combat: false,
  },
  pokemon: {
    event: "a Pokémon League battle, team against team",
    narrator: "a Pokémon League battle announcer",
    signature: "each Pokémon's real moves, types and abilities, named",
    matchups: "type matchups and one-on-one switches between Pokémon from opposite teams",
    labels: ["Lead-Off", "First Switch", "Type Advantage", "The Scare", "Turning Point", "Final Knockout"],
    settings: ["the Indigo Plateau finals", "a gym battle in a volcano gym", "a stadium under the lights", "a rain-soaked outdoor arena", "a rooftop battle at dusk"],
    conditions: ["heavy rain", "harsh sunlight", "a sandstorm", "hail", "a roaring crowd"],
    twists: ["a critical hit", "a status condition at the worst moment", "a surprise switch-in", "a last Pokémon standing on a sliver of health", "a held item that saves the day"],
    combat: true,
  },
  films: {
    event: "an awards-season race between the two line-ups, from premiere to the big night",
    narrator: "an entertainment reporter covering awards season",
    signature: "each film's real standout scenes, performances, quotes and craft, named",
    matchups: "head-to-head category battles between films from opposite line-ups",
    labels: ["Premiere Night", "Reviews Drop", "Opening Weekend", "Word of Mouth", "Awards Night", "Final Tally"],
    settings: ["a red carpet in Cannes", "the Oscars in Hollywood", "a packed opening weekend", "a festival premiere in Venice", "a midnight screening crowd"],
    conditions: ["a fierce critics' debate", "a viral trailer", "a crowded release weekend", "a surprise festival buzz"],
    twists: ["a surprise snub", "a late-surging underdog", "a standing ovation", "a box office upset", "a leaked review"],
    combat: false,
  },
  shows: {
    event: "a TV ratings and awards showdown between the two line-ups, across one season",
    narrator: "a TV critic covering the season",
    signature: "each show's real famous episodes, characters and moments, named",
    matchups: "head-to-head time-slot and category battles between shows from opposite line-ups",
    labels: ["Premiere", "Mid-Season", "The Big Episode", "Fan Theories", "Finale Night", "Emmys"],
    settings: ["the Emmys", "a streaming release night", "a fan convention panel", "a finale watch party", "a ratings war week"],
    conditions: ["spoilers everywhere", "a binge weekend", "a cliffhanger", "a fan backlash"],
    twists: ["a shocking finale", "a surprise renewal", "a twist nobody saw coming", "an awards upset"],
    combat: false,
  },
  food: {
    event: "a cooking competition, team against team, judged at the end",
    narrator: "a cooking-competition host",
    signature: "each dish's real ingredients, techniques, origins and flavours, named",
    matchups: "head-to-head tastings between dishes from opposite teams",
    labels: ["Doors Open", "First Course", "The Kitchen Heats Up", "The Scare", "Judges' Table", "Final Verdict"],
    settings: ["a night market in Bangkok", "a street food festival", "a cook-off on a sunny beach", "a judges' table in a Paris kitchen", "a county fair", "a rooftop food hall"],
    conditions: ["a sweltering kitchen", "a power cut at the stoves", "a long queue of hungry fans", "a missing ingredient"],
    twists: ["a dropped plate", "a secret ingredient", "a judge's surprise favourite", "a last-minute plating rescue"],
    combat: false,
  },
  countries: {
    event: "a head-to-head contest between the countries, built around the mission",
    narrator: "a travel show host",
    signature: "each country's real landmarks, food, culture and strengths, named",
    matchups: "head-to-head comparisons between countries from opposite teams",
    labels: ["First Impressions", "The Sights", "The Food", "The Scare", "Turning Point", "Final Verdict"],
    settings: ["a world travel expo", "a round-the-world race", "a global summit", "a travellers' awards night"],
    conditions: ["a holiday rush", "bad weather on the road", "a tight budget", "jet lag"],
    twists: ["a hidden gem discovered", "a cancelled flight", "a festival in full swing", "a local guide's tip"],
    combat: false,
  },
  flags: {
    event: "a flag design competition judged by a panel",
    narrator: "a design-show host",
    signature: "each flag's real colours, symbols and history, named",
    matchups: "head-to-head design comparisons between flags from opposite teams",
    labels: ["Unveiling", "First Look", "Symbolism Round", "The Scare", "Judges Confer", "Winner Announced"],
    settings: ["a design museum gala", "a stadium of waving flags", "an Olympic opening ceremony", "a design awards night"],
    conditions: ["a windy day", "a picky judging panel", "a crowd vote"],
    twists: ["a surprise backstory", "a design flaw spotted", "a crowd favourite emerges"],
    combat: false,
  },
  books: {
    event: "a literary showdown between the two shelves, built around the mission",
    narrator: "a book-show host",
    signature: "each book's real characters, famous lines, plot turns and themes, named",
    matchups: "head-to-head comparisons between books from opposite shelves",
    labels: ["Opening Pages", "First Chapter", "The Plot Thickens", "The Scare", "Final Chapter", "The Verdict"],
    settings: ["a heated book club night", "a literary prize ceremony", "a bookshop reading", "a library after hours"],
    conditions: ["a divided jury", "a reader vote", "a late-night reading marathon"],
    twists: ["a surprise ending reread", "a famous author's endorsement", "a twist in the judging"],
    combat: false,
  },
  music: {
    event: "a battle of the bands on one stage, set against set",
    narrator: "a music festival MC",
    signature: "each artist's real hits, signature sounds, voices and stage moments, named",
    matchups: "head-to-head sets and duets between artists from opposite line-ups",
    labels: ["Soundcheck", "Opening Set", "Crowd Favourite", "The Scare", "Headline Set", "Encore"],
    settings: ["a festival main stage at sunset", "a packed stadium tour stop", "a rooftop gig", "a TV awards show stage", "a legendary small club"],
    conditions: ["a rainstorm over the crowd", "a sound system glitch", "a crowd of thousands singing along"],
    twists: ["a surprise guest", "a mic that cuts out", "an acoustic moment", "a crowd that won't let them leave"],
    combat: false,
  },
  history: {
    event: "an event built around the mission, played out by the historical figures",
    narrator: "a history documentary narrator",
    signature: "each figure's real achievements, famous quotes, skills and character, named",
    matchups: "head-to-head moments between figures from opposite teams",
    labels: ["Opening", "First Move", "Momentum Swing", "The Scare", "Turning Point", "Final Act"],
    settings: ["a grand palace hall", "a council chamber", "a battlefield at dawn", "a candle-lit banquet", "a crowded town square"],
    conditions: ["a tense crowd", "a storm outside", "a deadline at dawn"],
    twists: ["a secret alliance", "a stirring speech", "a plan that backfires", "a surprise arrival"],
    combat: false,
  },
  animals: {
    event: "a wild-nature contest built around the mission, told like a nature documentary",
    narrator: "a nature documentary narrator",
    signature: "each animal's real hunting styles, defences, senses and behaviours, named",
    matchups: "head-to-head encounters between animals from opposite teams",
    labels: ["Dawn", "First Encounter", "The Chase", "The Scare", "Turning Point", "Nightfall"],
    settings: ["the Serengeti at dawn", "a monsoon rainforest", "the Arctic ice", "a coral reef", "a desert at dusk"],
    conditions: ["a drought", "a storm rolling in", "a long migration", "scarce food"],
    twists: ["an ambush from cover", "a sudden river crossing", "a change in the wind", "a lucky escape"],
    combat: true,
  },
  celebrities: {
    event: "a showbiz contest built around the mission",
    narrator: "a celebrity gossip host",
    signature: "each star's real famous roles, songs, records and moments, named",
    matchups: "head-to-head moments between stars from opposite teams",
    labels: ["Red Carpet", "First Impressions", "The Buzz", "The Scare", "Turning Point", "Final Curtain"],
    settings: ["a gala in Los Angeles", "an awards night", "a talk-show set", "a charity dinner", "a film premiere"],
    conditions: ["paparazzi everywhere", "a live broadcast", "a viral moment"],
    twists: ["a surprise speech", "a wardrobe malfunction", "a standing ovation", "a rival's comeback"],
    combat: false,
  },
};

/** The story frame for a topic: its family's frame, or the action frame for characters, myths and gear. */
export function frameFor(topic?: string): StoryFrame {
  const family = topic ? FAMILY_OF[topic] : undefined;
  return (family && FRAMES[family]) || ACTION;
}
