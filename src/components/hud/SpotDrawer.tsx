"use client";

import { motion, useDragControls, type MotionProps, type PanInfo } from "framer-motion";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { useTripStore } from "@/lib/store";
import type { Spot } from "@/lib/types";
import { useEscapeKey } from "@/lib/useOutsideClick";
import { Check, Home, ImagePlus, IndianRupee, Navigation, Star, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { format, startOfToday } from "date-fns";
import { TodoList } from "./TodoList";
import { haversineKm, formatKm } from "@/lib/distance";
import { downscaleImage } from "@/lib/images";
import { notify } from "@/lib/notices";

const COMPANIONS = ["alone", "friends", "family", "colleagues"];

/**
 * Spot editor. `panel`: the 380px glass panel anchored under the filter column
 * on md+. `sheet`: a full-width bottom sheet with a drag handle on phones.
 */
export function SpotDrawer({ id, variant }: { id: string; variant: "panel" | "sheet" }) {
  const spot = useTripStore((s) => s.spots.find((x) => x.id === id));
  const update = useTripStore((s) => s.updateSpot);
  const remove = useTripStore((s) => s.removeSpot);
  const toggle = useTripStore((s) => s.toggleStatus);
  const markCompleted = useTripStore((s) => s.markCompleted);
  const setReviewing = useTripStore((s) => s.setReviewing);
  const showToast = useTripStore((s) => s.showToast);
  const currentLocation = useTripStore((s) => s.currentLocation);
  const activeHome = useTripStore((s) => s.homes.find((h) => h.id === s.activeHomeId));
  const close = () => useTripStore.getState().setSelected(null);
  const [picking, setPicking] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragControls = useDragControls();

  // Escape closes the date picker before it closes the drawer.
  useEscapeKey(() => setPicking(false), picking);

  const onPhotoChosen = async (file: File | undefined) => {
    if (!spot || !file) return;
    try {
      // Downscale before storing: a raw phone photo is several MB of base64 and
      // would blow the localStorage budget on its own.
      const photo = await downscaleImage(file);
      update(spot.id, { photo });
    } catch (err) {
      notify({
        tag: "photo",
        kind: "error",
        text: `Couldn't add that photo. ${err instanceof Error ? err.message : ""}`.trim(),
      });
    }
  };

  // Delete is undoable (toast) rather than instant: the spot is restored at its old position.
  const onDelete = () => {
    if (!spot) return;
    const snapshot = spot;
    const index = useTripStore.getState().spots.findIndex((x) => x.id === snapshot.id);
    remove(snapshot.id); // also clears the selection
    showToast(`Deleted “${snapshot.name}”`, {
      label: "Undo",
      onClick: () => useTripStore.getState().addSpot(snapshot, index),
    });
  };

  const onSheetDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) close();
  };

  if (!spot) return null;
  const scheduled = spot.scheduledFor ? new Date(spot.scheduledFor) : undefined;
  const today = startOfToday();
  const sheet = variant === "sheet";

  const motionProps: MotionProps = sheet
    ? {
        initial: { y: "100%" }, animate: { y: 0 }, exit: { y: "100%" },
        // Only the handle starts a drag, so the sheet's own content still scrolls.
        drag: "y", dragControls, dragListener: false,
        dragConstraints: { top: 0, bottom: 0 }, dragElastic: { top: 0, bottom: 0.6 },
        onDragEnd: onSheetDragEnd,
      }
    : { initial: { x: 480, opacity: 0 }, animate: { x: 0, opacity: 1 }, exit: { x: 480, opacity: 0 } };

  return (
    <motion.aside
      {...motionProps}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      aria-label={`Details for ${spot.name}`}
      style={sheet ? { borderRadius: "1.25rem 1.25rem 0 0" } : undefined}
      className={
        sheet
          ? "pointer-events-auto glass fixed inset-x-0 bottom-0 z-20 max-h-[85dvh] overflow-y-auto px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          : "pointer-events-auto glass min-h-0 max-h-full w-[380px] max-w-[calc(100vw-2.5rem)] overflow-y-auto p-5"
      }>
      {sheet && (
        <div
          onPointerDown={(e) => dragControls.start(e)}
          className="sticky top-0 z-10 -mx-4 flex cursor-grab touch-none justify-center bg-gradient-to-b from-white/90 to-transparent pb-3 pt-2 active:cursor-grabbing"
          aria-hidden>
          <span className="h-1.5 w-12 rounded-full bg-gray-300" />
        </div>
      )}

      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold">{spot.category} · {spot.transport}</div>
          <input
            value={spot.name}
            onChange={(e) => update(spot.id, { name: e.target.value })}
            aria-label="Spot name"
            className="bg-transparent text-xl font-semibold text-gray-900 outline-none w-full mt-1 focus:bg-gray-100 rounded px-1 -mx-1"
          />
          <div className="text-xs text-gray-500 mt-1 font-mono">{spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}</div>
        </div>
        <button onClick={close} className="rounded-full p-1.5 hover:bg-gray-100 text-gray-600" aria-label="Close">
          <X className="size-4" />
        </button>
      </header>

      <section className="mt-5 grid grid-cols-2 gap-2 text-sm">
        <Select label="Category" value={spot.category}
          onChange={(v) => update(spot.id, { category: v as Spot["category"] })}
          options={["temple", "food", "hills", "shopping"]} />
        <Select label="Transport" value={spot.transport}
          onChange={(v) => update(spot.id, { transport: v as Spot["transport"] })}
          options={["bus", "bike", "car", "walk", "train"]} />
      </section>

      <section className="mt-3">
        <Select label="Who you go with" value={spot.companion ?? ""} placeholder="Not decided yet"
          onChange={(v) => update(spot.id, { companion: v ? (v as Spot["companion"]) : undefined })}
          options={COMPANIONS} />
      </section>

      <section className="mt-5">
        <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">Photo</div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onPhotoChosen(e.target.files?.[0])}
        />
        {spot.photo ? (
          <div className="relative group rounded-lg overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={spot.photo} alt={spot.name} className="w-full h-40 object-cover" />
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 pointer-coarse:bg-black/30">
              <button
                onClick={() => fileRef.current?.click()}
                className="px-3 py-1.5 rounded-md bg-white text-gray-900 text-xs font-medium shadow">
                Replace
              </button>
              <button
                onClick={() => update(spot.id, { photo: undefined })}
                className="px-3 py-1.5 rounded-md bg-red-500 text-white text-xs font-medium shadow">
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => fileRef.current?.click()}
            className="w-full h-28 rounded-lg border-2 border-dashed border-gray-300 text-gray-500 hover:border-amber-400 hover:text-amber-600 hover:bg-amber-50 transition-colors flex flex-col items-center justify-center gap-1.5 text-xs">
            <ImagePlus className="size-5" />
            Add a photo
          </button>
        )}
      </section>

      <section className="mt-5">
        <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">Scheduled for</div>
        <button
          onClick={() => setPicking((p) => !p)}
          aria-expanded={picking}
          className="w-full px-3 py-2 text-left text-sm rounded-lg bg-gray-100 text-gray-900 hover:bg-gray-200 transition-colors">
          {scheduled ? format(scheduled, "EEEE, MMM d, yyyy") : "Pick a date…"}
        </button>
        {picking && (
          <div className="rdp-vazhi mt-2 rounded-lg bg-gray-50 p-2 text-gray-900">
            <DayPicker
              mode="single"
              selected={scheduled}
              defaultMonth={scheduled ?? today}
              disabled={{ before: today }}
              onSelect={(d) => {
                update(spot.id, { scheduledFor: d ? d.toISOString() : null });
                setPicking(false);
              }}
            />
          </div>
        )}
      </section>

      <section className="mt-5">
        <textarea
          placeholder="Notes…"
          aria-label="Notes"
          value={spot.notes ?? ""}
          onChange={(e) => update(spot.id, { notes: e.target.value })}
          className="w-full min-h-[80px] bg-gray-100 text-gray-900 placeholder-gray-400 rounded-lg p-3 text-sm outline-none resize-none focus:bg-gray-50 focus:ring-2 focus:ring-amber-300"
        />
      </section>

      {/* Budget */}
      <section className="mt-5">
        <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">Travel budget</div>
        <div className="flex items-center gap-2 bg-gray-100 rounded-lg px-3 py-2 focus-within:bg-gray-50 focus-within:ring-2 focus-within:ring-amber-300">
          <IndianRupee className="size-4 text-gray-500" />
          <input
            type="number"
            inputMode="decimal"
            min={0}
            value={spot.budget ?? ""}
            onChange={(e) => update(spot.id, { budget: e.target.value === "" ? undefined : Number(e.target.value) })}
            placeholder="e.g. 2500"
            aria-label="Travel budget in rupees"
            className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none"
          />
        </div>
      </section>

      {/* Distance from you (great-circle, not a route) */}
      {currentLocation && (
        <section className="mt-5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">Straight-line distance from you</div>
          <div className="flex items-center gap-2 bg-blue-50 rounded-lg px-3 py-2.5 text-blue-800">
            <Navigation className="size-4" />
            <span className="font-semibold text-base">
              {formatKm(haversineKm([currentLocation.lng, currentLocation.lat], [spot.lng, spot.lat]))}
            </span>
            <span className="ml-auto text-[11px] text-blue-600 tabular-nums">
              as the crow flies · from {currentLocation.lat.toFixed(3)}, {currentLocation.lng.toFixed(3)}
            </span>
          </div>
        </section>
      )}

      {/* Distance from active home */}
      {activeHome && (
        <section className="mt-3">
          <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">Straight-line distance from home</div>
          <div className="flex items-center gap-2 bg-amber-50 rounded-lg px-3 py-2.5 text-amber-800">
            <Home className="size-4" />
            <span className="font-semibold text-base">
              {formatKm(haversineKm([activeHome.lng, activeHome.lat], [spot.lng, spot.lat]))}
            </span>
            <span className="ml-auto text-[11px] text-amber-700 truncate max-w-[160px]">
              as the crow flies · from {activeHome.name}
            </span>
          </div>
        </section>
      )}

      {/* Packing list */}
      <section className="mt-5">
        <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">Things to pack</div>
        <TodoList
          items={spot.packingList ?? []}
          onChange={(next) => update(spot.id, { packingList: next })}
          placeholder="e.g. Sunscreen, power bank…"
          emptyHint="Nothing added yet — type and press Enter."
        />
      </section>

      {/* To-do list */}
      <section className="mt-5">
        <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">To-do at this place</div>
        <TodoList
          items={spot.todoList ?? []}
          onChange={(next) => update(spot.id, { todoList: next })}
          placeholder="e.g. Try filter coffee, sunset view…"
          emptyHint="No tasks yet."
        />
      </section>

      {/* Completed summary */}
      {spot.status === "completed" && (spot.rating || spot.review || (spot.gallery?.length ?? 0) > 0) && (
        <section className="mt-5 rounded-xl bg-emerald-50 border border-emerald-100 p-3">
          <div className="flex items-center justify-between">
            <div className="text-[10px] uppercase tracking-[0.14em] text-emerald-700 font-semibold">Your review</div>
            <button
              onClick={() => setReviewing(spot.id)}
              className="text-[11px] text-emerald-700 hover:underline font-medium">
              Edit
            </button>
          </div>
          {spot.rating ? (
            <div className="mt-1.5 flex gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n}
                  className={`size-4 ${n <= (spot.rating ?? 0) ? "fill-amber-400 text-amber-400" : "fill-transparent text-gray-300"}`} />
              ))}
            </div>
          ) : null}
          {spot.review && <p className="mt-2 text-sm text-gray-700 italic">“{spot.review}”</p>}
          {(spot.gallery?.length ?? 0) > 0 && (
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {(spot.gallery ?? []).slice(0, 6).map((u, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={u} alt="" className="aspect-square w-full object-cover rounded-md" />
              ))}
            </div>
          )}
        </section>
      )}

      <footer className="mt-5 flex gap-2">
        <button
          onClick={() => {
            if (spot.status === "completed") toggle(spot.id);   // un-complete
            else markCompleted(spot.id);                         // → opens review modal
          }}
          className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-colors ${
            spot.status === "completed" ? "bg-emerald-100 text-emerald-700" : "bg-amber-500 text-white hover:bg-amber-600"
          }`}>
          <Check className="size-4" />
          {spot.status === "completed" ? "Completed" : "Mark Complete"}
        </button>
        <button
          onClick={onDelete}
          className="rounded-xl p-2.5 bg-red-50 text-red-600 hover:bg-red-100" aria-label="Delete spot" title="Delete (undo from the toast)">
          <Trash2 className="size-4" />
        </button>
      </footer>
    </motion.aside>
  );
}

function Select({ label, value, onChange, options, placeholder }: {
  label: string; value: string; onChange: (v: string) => void; options: string[]; placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold">{label}</span>
      <select
        value={value} onChange={(e) => onChange(e.target.value)}
        className={`mt-1 w-full bg-gray-100 rounded-lg px-3 py-2 text-sm outline-none focus:bg-gray-50 focus:ring-2 focus:ring-amber-300 capitalize ${
          value ? "text-gray-900" : "text-gray-500"
        }`}>
        {placeholder !== undefined && <option value="" className="bg-white text-gray-500">{placeholder}</option>}
        {options.map((o) => <option key={o} value={o} className="bg-white text-gray-900">{o}</option>)}
      </select>
    </label>
  );
}
