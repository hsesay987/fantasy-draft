"use client";

import { User } from "lucide-react";
import { TopicIcon } from "./icons/TopicIcon";
import { cleanAvatar, type Avatar } from "../topicDraft/avatar";

/** An account's icon: its chosen glyph on its colour, or a plain person when none is set. */
export function UserAvatar({ avatar, size = 28, className = "" }: { avatar?: unknown; size?: number; className?: string }) {
  const a = cleanAvatar(avatar) as Avatar | null | undefined;
  if (!a) return <span className={`inline-grid place-items-center rounded-full bg-white/10 ${className}`} style={{ width: size, height: size }}><User className="h-1/2 w-1/2" aria-hidden /></span>;
  return (
    <span className={`inline-grid place-items-center rounded-full ${className}`} style={{ width: size, height: size, background: a.bg, color: a.fg }}>
      <span style={{ width: size * 0.6, height: size * 0.6 }} className="block"><TopicIcon id={a.glyph} className="h-full w-full" /></span>
    </span>
  );
}
