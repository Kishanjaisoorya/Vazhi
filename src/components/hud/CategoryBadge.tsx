import { Check } from "lucide-react";
import { CATEGORIES } from "@/lib/catalog";
import type { Category } from "@/lib/types";

/**
 * A place's map pin, as a small square: filled with the category colour while
 * it is still to visit, outlined with a tick once it has been.
 */
export function CategoryBadge({
  category,
  visited = false,
  size = "md",
}: {
  category: Category;
  visited?: boolean;
  size?: "sm" | "md";
}) {
  const { color, icon: Icon } = CATEGORIES[category];
  const box = size === "sm" ? "size-5 rounded-md" : "size-8 rounded-lg";
  const glyph = size === "sm" ? "size-3" : "size-4";
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center ${box}`}
      style={
        visited
          ? { background: "#fff", color, boxShadow: `inset 0 0 0 1.5px ${color}` }
          : { background: color, color: "#fff" }
      }>
      {visited ? <Check className={glyph} strokeWidth={2.8} /> : <Icon className={glyph} strokeWidth={2.2} />}
    </span>
  );
}
