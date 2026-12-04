"use client";

import { useParams } from "next/navigation";
import { Builder } from "../../Builder";

export default function EditListPage() {
  const { slug } = useParams<{ slug: string }>();
  return <Builder slug={slug} />;
}
