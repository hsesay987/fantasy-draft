// The two people a puzzle joins are shown by photo, so it has to be the right person. Photos come from the Wikipedia
// page with exactly this title, never from a search: a shared name ("Eddie Jones") finds somebody else that way.

import type { ChainFile } from "../topicDraft/chain/rules";

/** Names that lead to a list of namesakes, with the page of the one who is in our records. */
export const PAGE: Record<string, string> = {
  "Tom Chambers": "Tom Chambers (basketball)",
  "Mike Conley": "Mike Conley (basketball)",
  "Walter Davis": "Walter Davis (basketball)",
  "Joe Johnson": "Joe Johnson (basketball)",
  "Kevin Johnson": "Kevin Johnson (basketball player)",
  "Bobby Jones": "Bobby Jones (basketball, born 1951)",
  "Eddie Jones": "Eddie Jones (basketball)",
  "Sam Jones": "Sam Jones (basketball, born 1933)",
  "Anthony Mason": "Anthony Mason (basketball)",
  "Kevin McHale": "Kevin McHale (basketball)",
  "Ben Wallace": "Ben Wallace (basketball)",
  "Chris Evans": "Chris Evans (actor)",
  "Anthony Edwards": "Anthony Edwards (actor)",
  "Brian Cox": "Brian Cox (actor)",
  "Andrew Scott": "Andrew Scott (actor)",
  "Michelle Williams": "Michelle Williams (actress)",
  "Jesse Williams": "Jesse Williams (actor)",
  "Meghan Markle": "Meghan, Duchess of Sussex",
  "Mike Evans": "Mike Evans (wide receiver)",
  "Michael Thomas": "Michael Thomas (wide receiver, born 1993)",
  "Tim Brown": "Tim Brown (American football)",
  "Mark Andrews": "Mark Andrews (American football)",
  "Richard Sherman": "Richard Sherman (American football)",
  "Chris Jones": "Chris Jones (defensive tackle, born 1994)",
  "Fred Warner": "Fred Warner (American football)",
  "Ronaldo Nazário": "Ronaldo (Brazilian footballer)",
  "Luis Suárez": "Luis Suárez (Uruguayan footballer)",
  "Xavi": "Xavi (footballer, born 1980)",
  "Raúl": "Raúl González",
  "Pepe": "Pepe (footballer, born February 1983)",
};
export const photoOf = (name: string) => `page:${Object.hasOwn(PAGE, name) ? PAGE[name] : name}`;

/** Every photo a topic's puzzles usually show: the well-known people pairs start and end with, and the daily's. Team and
 * Hard pairs reach further and look theirs up live. scripts/resolveImages.ts stores these ahead of time. */
export function shownPhotos(file: ChainFile): string[] {
  const name = new Map(file.people.map((p) => [p[0], p[1]]));
  return [...new Set([...(file.known ?? []), ...file.daily.flat(), ...file.practice.flat()].map((id) => photoOf(name.get(id)!)))];
}
