import { redirect } from "next/navigation";
import { CHAIN_TOPICS } from "../topicDraft/chain/topics";

/** One topic so far, so straight to it. This becomes the topic picker when films arrive. */
export default function SixDegreesHub() {
  redirect(`/sixdegrees/${CHAIN_TOPICS[0]!.id}`);
}
