export type TopPicPool = "NBA" | "NFL" | "CARTOON" | "SUPERHERO" | "MULTI";

export type TopPicPromptCard = {
  id: string;
  text: string;
  pool: TopPicPool;
  rating: "family" | "adult";
  tags?: string[];
};

export type TopPicResponseCard = {
  id: string;
  text: string;
  pool: TopPicPool;
  source: string;
  rating?: "family" | "adult";
};

function mulberry32(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: T[], seed: string): T[] {
  const rand = mulberry32(
    seed
      .split("")
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0) || 1
  );
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
