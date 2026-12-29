// The approved stat changes on their way to the catalogs. The site fetches the list on every page, but the catalogs are big
// and only load where a game needs them, so this holds the list until they do. Keep this file free of catalog imports.
export type StatOverride = { topicId: string; itemId: string; stat: string; value: number };

let latest: StatOverride[] | null = null;
let apply: ((list: StatOverride[]) => void) | null = null;

export function feedStatOverrides(list: StatOverride[]): void {
  latest = list;
  apply?.(list);
}
/** The catalogs call this as they load: they get the list now if it is here, and whenever a new one arrives. */
export function onStatOverrides(f: (list: StatOverride[]) => void): void {
  apply = f;
  if (latest) f(latest);
}
