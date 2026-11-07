"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Home, MapPin, Plus, Star, Trash2, ChevronDown, Pencil, Check } from "lucide-react";
import { useRef, useState } from "react";
import { useTripStore, type Home as HomeEntry } from "@/lib/store";
import { useOutsideClick } from "@/lib/useOutsideClick";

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
  const popoverRef = useRef<HTMLDivElement>(null);

  useOutsideClick(popoverRef, () => setOpen(false), open);

  const activeHome = homes.find((h) => h.id === activeHomeId);

  const startEdit = (id: string, current: string) => {
    setEditingId(id);
    setEditName(current);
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
      label: "Undo",
      onClick: () => {
        const st = useTripStore.getState();
        st.addHome({ id: h.id, name: h.name, lng: h.lng, lat: h.lat });
        if (wasActive) st.setActiveHome(h.id);
      },
    });
  };

  return (
    <div ref={popoverRef} className="relative">
      <motion.button
        whileTap={{ scale: 0.96 }}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`glass flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium min-w-[220px] ${
          homeAddMode ? "ring-2 ring-amber-500 text-amber-700" : "text-gray-800"
        }`}
        title="Manage your homes">
        <Home className={`size-4 ${homeAddMode ? "text-amber-600 animate-pulse" : "text-amber-500"}`} />
        <span className="flex-1 text-left truncate">
          {homeAddMode
            ? "Click map to add home"
            : activeHome
              ? `Home: ${activeHome.name}`
              : homes.length > 0
                ? "Pick active home"
                : "Add your home"}
        </span>
        <ChevronDown className={`size-4 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="glass absolute mt-2 left-0 w-[min(300px,calc(100vw-6rem))] max-h-[70vh] overflow-hidden flex flex-col p-3 z-30">
            <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2 flex items-center gap-1.5">
              <Home className="size-3.5" /> My homes
            </div>

            <button
              onClick={() => { setHomeAddMode(!homeAddMode); setOpen(false); }}
              className={`w-full flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-lg border mb-3 ${
                homeAddMode
                  ? "bg-amber-500 text-white border-amber-500"
                  : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
              }`}>
              <Plus className="size-3.5" />
              {homeAddMode ? "Cancel — click map" : "Add home (pick on map)"}
            </button>

            <ul className="overflow-y-auto max-h-[45vh] -mx-1 px-1 space-y-1">
              {homes.length === 0 && (
                <li className="px-3 py-6 text-center text-xs text-gray-400 italic">
                  No homes yet. Click <strong className="text-amber-600">Add home</strong> and drop a pin on the map.
                </li>
              )}
              {homes.map((h) => {
                const isActive = h.id === activeHomeId;
                const isEditing = h.id === editingId;
                return (
                  <li key={h.id}>
                    <div
                      className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg ${
                        isActive ? "bg-amber-100 ring-1 ring-amber-300" : "hover:bg-gray-100"
                      }`}>
                      <button
                        onClick={() => setActiveHome(h.id)}
                        className="shrink-0"
                        title={isActive ? "Active home" : "Set as active home"}>
                        <Star
                          className={`size-4 ${
                            isActive ? "fill-amber-400 text-amber-500" : "text-gray-300 hover:text-amber-400"
                          }`}
                        />
                      </button>

                      <div className="flex-1 min-w-0">
                        {isEditing ? (
                          <input
                            autoFocus
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onBlur={commitEdit}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitEdit();
                              if (e.key === "Escape") { e.preventDefault(); setEditingId(null); } // keep the popover open
                            }}
                            className="w-full bg-white border border-gray-300 rounded px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-amber-300"
                          />
                        ) : (
                          <button
                            onClick={() => setActiveHome(h.id)}
                            className="block w-full text-left">
                            <div className={`text-sm truncate ${isActive ? "font-semibold text-amber-800" : "text-gray-800"}`}>
                              {h.name}
                            </div>
                            <div className="text-[11px] text-gray-500 flex items-center gap-1">
                              <MapPin className="size-3" />
                              <span className="tabular-nums">{h.lat.toFixed(4)}, {h.lng.toFixed(4)}</span>
                            </div>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100 transition-opacity">
                        {isEditing ? (
                          <button
                            onClick={commitEdit}
                            className="p-1 rounded hover:bg-white text-green-600"
                            title="Save">
                            <Check className="size-3.5" />
                          </button>
                        ) : (
                          <button
                            onClick={() => startEdit(h.id, h.name)}
                            className="p-1 rounded hover:bg-white text-gray-500"
                            title="Rename">
                            <Pencil className="size-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => deleteHome(h)}
                          className="p-1 rounded hover:bg-white text-red-500"
                          title="Delete">
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {homes.length > 0 && activeHome && (
              <p className="mt-2 text-[10px] text-gray-500 leading-snug">
                ⭐ Active home is used to show distance to each destination.
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
