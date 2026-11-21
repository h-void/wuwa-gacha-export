import { useState } from "react";
import { Sword } from "lucide-react";

interface ItemAvatarProps {
  resourceId: number;
  name: string;
  qualityLevel: number;
  resourceType: string;
  iconSrc?: string;
  size?: "sm" | "md";
}

function isWeaponItem(resourceId: number, resourceType: string): boolean {
  const lower = resourceType.trim().toLowerCase();
  if (lower.includes("武器") || lower.includes("weapon") || lower.includes("무기")) {
    return true;
  }
  if (
    lower.includes("角色") ||
    lower.includes("共鸣") ||
    lower.includes("共鳴") ||
    lower.includes("resonator") ||
    lower.includes("character") ||
    lower.includes("공명자")
  ) {
    return false;
  }
  return resourceId >= 100_000;
}

function rarityFrameClass(qualityLevel: number): string {
  if (qualityLevel >= 5) {
    return "bg-gradient-to-br from-[#523b16] via-[#271f16] to-[#121622] ring-1 ring-amber-400/80 text-amber-200";
  }
  if (qualityLevel === 4) {
    return "bg-gradient-to-br from-[#3d255e] via-[#221a36] to-[#121622] ring-1 ring-violet-400/70 text-violet-200";
  }
  return "bg-gradient-to-br from-[#2d3548] via-[#1f2533] to-[#141824] ring-1 ring-slate-400/55 text-slate-200";
}

function extractInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  return Array.from(trimmed)[0]?.toUpperCase() ?? "?";
}

export function ItemAvatar({
  resourceId,
  name,
  qualityLevel,
  resourceType,
  iconSrc,
  size = "sm",
}: ItemAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(iconSrc) && failedSrc !== iconSrc;
  const weapon = isWeaponItem(resourceId, resourceType);

  const sizeClass = size === "md" ? "h-9 w-9 rounded-xl text-sm" : "h-7 w-7 rounded-lg text-xs";

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden shadow-xs select-none ${sizeClass} ${rarityFrameClass(
        qualityLevel,
      )}`}
    >
      {showImage ? (
        <img
          src={iconSrc}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(iconSrc ?? null)}
          className={
            weapon ? "h-full w-full object-contain p-0.5" : "h-full w-full object-cover object-top"
          }
        />
      ) : weapon ? (
        <Sword size={size === "md" ? 16 : 13} className="opacity-85" />
      ) : (
        <span className="font-bold tracking-tight">{extractInitial(name)}</span>
      )}
    </div>
  );
}
