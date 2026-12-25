"use client";

import { Check, House, Pencil, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useTripStore, type Home as HomeEntry } from "@/lib/store";
import { useOutsideClick } from "@/lib/useOutsideClick";
import { cx } from "@/lib/cx";

/**
 * Saved home bases. Distances are measured from the selected one (unless your
 * current location is set). Lives in the panel's footer; opens upward.
 */
export function HomesControl() {
  const homes = useTripStore((s) => s.homes);
  const activeHomeId = useTripStore((s) => s.activeHomeId);
  const setActiveHome = useTripStore((s) => s.setActiveHome);
  const removeHome = useTripStore((s) => s.removeHome);
  const updateHome = useTripStore((s) => s.updateHome);
  const homeAddMode = useTripStore((s) => s.homeAddMode);
  const setHomeAddMode = useTripStore((s) => s.setHomeAddMode);
  const showToast = useTripStore((s) => s.showToast);

  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useOutsideClick(rootRef, () => setOpen(false), open);

  const activeHome = homes.find((h) => h.id === activeHomeId);

  const startEdit = (h: HomeEntry) => {
    setEditingId(h.id);
    setEditName(h.name);
  };
  const commitEdit = () => {
    if (editingId && editName.trim()) updateHome(editingId, { name: editName.trim() });
    setEditingId(null);
  };
  // Deleting is undoable from the toast instead of needing a confirm dialog.
  const deleteHome = (h: HomeEntry) => {
    const wasActive = h.id === activeHomeId;
    removeHome(h.id);
    showToast(`Deleted home “${h.name}”`, {
      action: {
        label: "Undo",
        onClick: () => {
          const st = useTripStore.getState();
          st.addHome({ id: h.id, name: h.name, lng: h.lng, lat: h.lat });
          if (wasActive) st.setActiveHome(h.id);
        },
      },
    });
  };

  return (
    <div ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={activeHome ? `Home: ${activeHome.name}` : "Add your home"}
        className={cx("btn btn-ghost w-full", homeAddMode && "bg-sand-2 text-ink")}>
        <House className="size-4 shrink-0" />
        <span className="truncate">{homeAddMode ? "Click the map" : "Homes"}</span>
      </button>

      {open && (
        <div className="panel pop-up absolute inset-x-2 bottom-full z-30 mb-1.5 flex max-h-[min(72dvh,520px)] flex-col p-3">
          <h3 className="text-[13px] font-semibold text-ink">Homes</h3>
          <p className="mt-0.5 text-xs leading-snug text-ink-3">
            Where you set out from. Distances are measured from the one you select.
          </p>

          {homes.length > 0 && (
            <ul className="scroll-area -mx-1 mt-2.5 min-h-0 overflow-y-auto px-1">
              {homes.map((h) => {
                const isActive = h.id === activeHomeId;
                const isEditing = h.id === editingId;
                return (
                  <li key={h.id} className={cx("group flex items-center gap-1 rounded-lg py-1 pl-2 pr-1", isActive ? "bg-sand" : "hover:bg-sand")}>
                    {isEditing ? (
                      <input
                        autoFocus
                        value={editName}
                        aria-label="Home name"
                        onChange={(e) => setEditName(e.target.value)}
                        onBlur={commitEdit}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitEdit();
                          if (e.key === "Escape") { e.preventDefault(); setEditingId(null); } // keep the popover open
                        }}
                        className="field my-0.5 min-h-8 flex-1"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveHome(h.id)}
                        aria-pressed={isActive}
                        title={isActive ? "Distances are measured from here" : "Measure distances from here"}
                        className="flex min-w-0 flex-1 items-center gap-2.5 py-1 text-left">
                        <span
                          className={cx(
                            "grid size-4 shrink-0 place-items-center rounded-full border",
                            isActive ? "border-ink" : "border-line-2 bg-white",
                          )}>
                          {isActive && <span className="size-2 rounded-full bg-ink" />}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium leading-tight text-ink">{h.name}</span>
                          <span className="mt-0.5 block text-[11px] tabular-nums text-ink-3">
                            {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                          </span>
                        </span>
                      </button>
                    )}

                    <span className="flex shrink-0 items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                      {isEditing ? (
                        <button type="button" onClick={commitEdit} aria-label="Save name" title="Save" className="grid size-7 place-items-center rounded-md text-leaf hover:bg-sand-2">
                          <Check className="size-3.5" />
                        </button>
                      ) : (
                        <button type="button" onClick={() => startEdit(h)} aria-label={`Rename ${h.name}`} title="Rename" className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-sand-2 hover:text-ink">
                          <Pencil className="size-3.5" />
                        </button>
                      )}
                      <button type="button" onClick={() => deleteHome(h)} aria-label={`Delete ${h.name}`} title="Delete (you can undo)" className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-danger-tint hover:text-danger">
                        <Trash2 className="size-3.5" />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          <button
            type="button"
            onClick={() => { setHomeAddMode(!homeAddMode); setOpen(false); }}
            className="btn btn-outline btn-sm mt-2.5 w-full shrink-0">
            <Plus className="size-3.5" />
            {homeAddMode ? "Cancel" : homes.length ? "Add another on the map" : "Add a home on the map"}
          </button>
        </div>
      )}
    </div>
  );
}
