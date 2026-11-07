"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";
import type { TodoItem } from "@/lib/types";

export function TodoList({
  items,
  onChange,
  placeholder = "Add an item…",
  emptyHint,
}: {
  items: TodoItem[];
  onChange: (next: TodoItem[]) => void;
  placeholder?: string;
  emptyHint?: string;
}) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    onChange([...items, { id: crypto.randomUUID(), text, done: false }]);
    setDraft("");
  };

  const toggle = (id: string) =>
    onChange(items.map((it) => (it.id === id ? { ...it, done: !it.done } : it)));

  const remove = (id: string) => onChange(items.filter((it) => it.id !== id));

  const doneCount = items.filter((i) => i.done).length;

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
          placeholder={placeholder}
          className="flex-1 bg-gray-100 text-gray-900 placeholder-gray-400 rounded-lg px-3 py-2 text-sm outline-none focus:bg-gray-50 focus:ring-2 focus:ring-amber-300"
        />
        <button
          onClick={add}
          aria-label="Add"
          className="rounded-lg bg-gray-900 text-white px-3 grid place-items-center hover:bg-gray-700">
          <Plus className="size-4" />
        </button>
      </div>

      {items.length > 0 ? (
        <>
          <ul className="mt-2 space-y-1">
            {items.map((it) => (
              <li
                key={it.id}
                className="group flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-gray-100">
                <button
                  onClick={() => toggle(it.id)}
                  aria-label={it.done ? "Mark not done" : "Mark done"}
                  className={`size-4 rounded border grid place-items-center transition-colors ${
                    it.done
                      ? "bg-emerald-500 border-emerald-500 text-white"
                      : "border-gray-300 hover:border-amber-500"
                  }`}>
                  {it.done && <Check className="size-3" />}
                </button>
                <span className={`flex-1 text-sm ${it.done ? "line-through text-gray-400" : "text-gray-800"}`}>
                  {it.text}
                </span>
                <button
                  onClick={() => remove(it.id)}
                  aria-label="Delete item"
                  className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 text-gray-400 hover:text-red-500 transition-opacity">
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1.5 text-[11px] text-gray-500">
            {doneCount} / {items.length} done
          </div>
        </>
      ) : emptyHint ? (
        <div className="mt-2 text-xs text-gray-400 italic">{emptyHint}</div>
      ) : null}
    </div>
  );
}
