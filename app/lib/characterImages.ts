// Pictures for catalog items. Most come from characterImages.json, resolved ahead of time by
// scripts/resolveImages.ts, so a fresh browser shows them at once. Anything missing from it is looked up
// live (Wikipedia, PokéAPI, AniList, the Superhero API) and cached in localStorage.
// Always optional: callers fall back to an initials avatar when nothing is found.
// The presolved map (about 400 KB) loads on first use, in its own chunk, so pages that show
// an avatar do not carry it in their bundle.
let STATIC: Record<string, string> | null = null;
let staticLoad: Promise<Record<string, string>> | null = null;
export function presolved(): Promise<Record<string, string>> {
  staticLoad ??= import("./characterImages.json")
    .then((m) => (STATIC = ((m as { default?: unknown }).default ?? m) as Record<string, string>))
    .catch(() => {
      staticLoad = null;
      return {};
    });
  return staticLoad;
}
const CACHE_KEY = "toppic:img:v3";
const API = "https://en.wikipedia.org/w/api.php";

let memory: Record<string, string | null> | null = null;
const inflight = new Map<string, Promise<string | null>>();
let active = 0;
const waiting: (() => void)[] = [];

function load(): Record<string, string | null> {
  if (memory) return memory;
  try {
    memory = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch {
    memory = {};
  }
  return memory!;
}

function persist() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(memory));
  } catch {
    /* storage unavailable or full */
  }
}

const slot = () =>
  new Promise<void>((resolve) => {
    if (active < 4) {
      active++;
      resolve();
    } else waiting.push(() => (active++, resolve()));
  });
const release = () => {
  active--;
  waiting.shift()?.();
};

/** Known picture for a query right now, or undefined. Starts loading the presolved map if it is not in yet. */
export const cachedImage = (query: string): string | null | undefined => {
  if (!imagesEnabled()) return undefined;
  if (!STATIC) void presolved();
  return STATIC?.[query] ?? load()[query];
};

type Pages = Record<string, { title?: string; thumbnail?: { source: string } }>;
const BAD = /logo|wordmark|flag_of|disambig|symbol/i;
/** A Wikipedia thumbnail worth showing, without its tracking query (it adds nothing but bytes). Shared with scripts/resolveImages.ts. */
export const usableThumb = (src: string | undefined): string | null => (src && !BAD.test(src) ? src.replace(/\?utm_.*$/, "") : null);

/** `exact`: only the page with this title, never the top search hit, which can be another person of the same name. */
async function wikiImage(name: string, exact = false): Promise<string | null> {
  const get = async (params: string) => {
    // pilicense=any: characters, films and books mostly have non-free lead images, which "free" (the default) skips.
    const res = await fetch(`${API}?action=query&format=json&origin=*&prop=pageimages&piprop=thumbnail&pithumbsize=320&pilicense=any&redirects=1&${params}`);
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const pages = data?.query?.pages ? (Object.values(data.query.pages) as Pages[string][]) : [];
    return pages.map((p) => usableThumb(p.thumbnail?.source)).find(Boolean) ?? null;
  };
  return (await get(`titles=${encodeURIComponent(name)}`)) ?? (exact ? null : await get(`generator=search&gsrlimit=1&gsrsearch=${encodeURIComponent(name)}`));
}

const slug = (n: string) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function pokeImage(name: string): Promise<string | null> {
  const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${slug(name)}`);
  if (!res.ok) return null;
  const d = await res.json();
  return d?.sprites?.other?.["official-artwork"]?.front_default ?? d?.sprites?.front_default ?? null;
}

/** A catalog row can name an exact character as "#<id>" when the search would rank someone else first. */
const exactId = (name: string): number | null => (/^#\d+$/.test(name) ? Number(name.slice(1)) : null);

async function aniImage(name: string): Promise<string | null> {
  const id = exactId(name);
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(
      id
        ? { query: "query($id:Int){Character(id:$id){image{large}}}", variables: { id } }
        : { query: "query($s:String){Page(perPage:1){characters(search:$s,sort:FAVOURITES_DESC){image{large}}}}", variables: { s: name } },
    ),
  });
  if (!res.ok) throw new Error(String(res.status));
  const d = await res.json();
  return (id ? d?.data?.Character?.image?.large : d?.data?.Page?.characters?.[0]?.image?.large) ?? null;
}

let heroIndex: Promise<Map<string, string>> | null = null;
const norm = (n: string) => n.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
async function heroImage(name: string): Promise<string | null> {
  heroIndex ??= fetch("https://akabab.github.io/superhero-api/api/all.json")
    .then((r) => r.json())
    .then((all: { id: number; name: string; images?: { sm?: string; md?: string } }[]) => {
      const m = new Map<string, string>();
      for (const h of all) {
        const src = h.images?.md ?? h.images?.sm ?? "";
        m.set(`#${h.id}`, src);
        if (!m.has(norm(h.name))) m.set(norm(h.name), src);
      }
      return m;
    })
    .catch(() => {
      heroIndex = null;
      return new Map<string, string>();
    });
  const idx = await heroIndex;
  return idx.get(exactId(name) ? name : norm(name)) || null;
}

/** Flags come straight from flagcdn by ISO code (Wikipedia flag images are filtered out above). */
const flagImage = async (code: string) => (/^[a-z]{2}(-[a-z]{3})?$/.test(code) ? `https://flagcdn.com/w320/${code}.png` : null);

/** For hero lists wider than the hero dataset: its picture when it has one, else Wikipedia's. */
const heroThenWiki = async (name: string) => (await heroImage(name)) ?? (exactId(name) ? null : wikiImage(name));

const PROVIDERS: Record<string, (name: string) => Promise<string | null>> = { wiki: (n) => wikiImage(n), page: (n) => wikiImage(n, true), poke: pokeImage, anilist: aniImage, hero: heroImage, herowiki: heroThenWiki, flag: flagImage };
export const imagesEnabled = () => process.env.NEXT_PUBLIC_CHARACTER_IMAGES !== "off";

/** Runs the provider for a "kind:name" query with no caching. Used live below and by scripts/resolveImages.ts. */
export function resolveImage(query: string): Promise<string | null> {
  const i = query.indexOf(":");
  const provider = PROVIDERS[query.slice(0, i)];
  return provider ? provider(query.slice(i + 1)) : Promise.resolve(null);
}

/** `query` is "kind:name". Returns an image URL or null. */
export async function fetchCharacterImage(query: string): Promise<string | null> {
  if (!imagesEnabled()) return null;
  const known = (STATIC ?? (await presolved()))[query];
  if (known) return known;
  const cache = load();
  if (query in cache) return Promise.resolve(cache[query]!);
  const running = inflight.get(query);
  if (running) return running;
  if (!PROVIDERS[query.slice(0, query.indexOf(":"))]) return Promise.resolve(null);
  const p = (async () => {
    await slot();
    try {
      const src = await resolveImage(query);
      cache[query] = src;
      persist();
      return src;
    } catch {
      return null; // transient failure: don't cache so we retry next time
    } finally {
      release();
      inflight.delete(query);
    }
  })();
  inflight.set(query, p);
  return p;
}
