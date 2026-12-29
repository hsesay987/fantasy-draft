import { CATEGORIES } from "../play/categories";
import { getCatalog } from "../topicDraft/catalogs";
import { PINPOINT_DATA } from "./data";

export { loadPinpoint, PINPOINT_TOPICS, savePinpoint, type PinpointRun } from "./topicList";

/** The topics the facts can carry: at least 25 picks with facts. topicList.ts names the same ones without loading the facts. */
export const factTopics = () => CATEGORIES.filter((c) => !c.hidden && Object.keys(PINPOINT_DATA[c.id]?.facts ?? {}).length >= 25);

/** The picks you can guess (and that can be the answer): the ones we have facts for. */
export const pinpointPicks = (pool: string) => {
  const facts = PINPOINT_DATA[pool]?.facts ?? {};
  return getCatalog(pool).filter((i) => facts[i.id]);
};
