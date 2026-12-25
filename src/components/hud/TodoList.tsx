"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import type { TodoItem } from "@/lib/types";
import { newId } from "@/lib/id";
import { cx } from "@/lib/cx";

/** A short checklist: type and press Enter to add, tick to mark done. */
export function TodoList({
  items,
  onChange,
  label,
  placeholder = "Add an item",
}: {
  items: TodoItem[];
  onChange: (next: TodoItem[]) => void;
  /** Names the list for screen readers, e.g. "Things to pack". */
  label: string;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...items, { id: newId(), text, done: false }]);
    setDraft("");
  };

  const toggle = (id: string) => onChange(items.map((it) => (it.id === id ? { ...it, done: !it.done } : it)));
  const remove = (id: string) => onChange(items.filter((it) => it.id !== id));

  return (
    <div>
      {items.length > 0 && (
        <ul className="mb-1.5" aria-label={label}>
          {items.map((it) => (
            <li key={it.id} className="group -mx-1.5 flex items-center gap-2.5 rounded-md px-1.5 py-1 hover:bg-sand">
              <button
                type="button"
                role="checkbox"
                aria-checked={it.done}
                aria-label={it.text}
                onClick={() => toggle(it.id)}
                className={cx(
                  "grid size-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors",
                  it.done ? "border-leaf bg-leaf text-white" : "border-line-2 bg-white hover:border-ink-3",
                )}>
                {it.done && <Check className="size-3" strokeWidth={3} />}
              </button>
              <span className={cx("min-w-0 flex-1 break-words text-[13px]", it.done ? "text-ink-3 line-through" : "text-ink")}>
                {it.text}
              </span>
              <button
                type="button"
                onClick={() => remove(it.id)}
                aria-label={`Remove ${it.text}`}
                className="grid size-6 shrink-0 place-items-center rounded text-ink-3 opacity-0 transition-opacity hover:bg-sand-2 hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-1.5">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add(); }
          }}
          placeholder={placeholder}
          aria-label={`Add to ${label.toLowerCase()}`}
          className="field"
        />
        <button type="button" onClick={add} disabled={!draft.trim()} aria-label="Add" className="btn btn-outline btn-icon shrink-0">
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}
