// Which topics have trivia, without the questions, for the pages that only list topics.
export const TRIVIA_POOLS = [
  "superheroes", "villains", "heroes-villains", "anime", "pokemon", "videogames", "disney", "movies",
  "history", "football", "films", "shows", "food", "geography", "flags", "books",
  "music", "mythology", "animals", "celebrities", "nba", "nfl", "cartoons", "desserts",
  "nba-teams", "nfl-teams", "football-clubs", "cartoon-shows", "anime-series", "fictional",
];
export const hasTrivia = (pool: string) => TRIVIA_POOLS.includes(pool);

// A pool made of other pools: it plays with their questions combined.
export const POOL_MEMBERS: Record<string, string[]> = {
  "heroes-villains": ["superheroes", "villains"],
  fictional: ["superheroes", "villains", "anime", "pokemon", "videogames", "disney", "movies"],
};
