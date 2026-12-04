"use client";

import { notFound, useParams } from "next/navigation";
import { Editor } from "../../Editor";
import { customKind, type CustomKind } from "../../../topicDraft/custom";

/** /create/vote makes a new Vote deck; /create/vote/<slug> edits one of yours. */
export default function CreatePage() {
  const { kind, slug } = useParams<{ kind: string; slug?: string[] }>();
  if (!customKind(kind)) notFound();
  return <Editor key={kind} kind={kind as CustomKind} slug={slug?.[0]} />;
}
