"use client";

import { motion, useDragControls, type PanInfo } from "framer-motion";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import {
  ArrowLeft, CalendarDays, Check, House, ImagePlus, IndianRupee, LocateFixed, RotateCcw, Star, Trash2, X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { format, startOfToday } from "date-fns";
import { useTripStore } from "@/lib/store";
import { Category, Companion, NEW_SPOT_NAME, Transport, UNTITLED_SPOT_NAME } from "@/lib/types";
import { CATEGORIES, COMPANIONS, TRANSPORTS } from "@/lib/catalog";
import { useEscapeKey } from "@/lib/useOutsideClick";
import { haversineKm, formatKm } from "@/lib/distance";
import { downscaleImage } from "@/lib/images";
import { notify } from "@/lib/notices";
import { TodoList } from "./TodoList";
import { CategoryBadge } from "./CategoryBadge";

const coordText = (lat: number, lng: number) =>
  `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? "E" : "W"}`;

/**
 * Everything about one place: what it is, when and how you are going, what to
 * bring, and how it went. `panel` fills the side panel in place of the list;
 * `sheet` is the bottom sheet on phones, dragged down by its handle to close.
 */
export function SpotDetail({ id, variant }: { id: string; variant: "panel" | "sheet" }) {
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
  const nameRef = useRef<HTMLTextAreaElement>(null);
  const dragControls = useDragControls();

  // The name is a text box that grows with its content, so a long one wraps instead of being cut off.
  const name = spot?.name;
  useLayoutEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    // The display face can arrive after the first paint and wrap the name differently.
    void document.fonts?.ready.then(fit);
  }, [name]);

  // A freshly dropped place still has its placeholder name: select it so typing
  // replaces it. Not on touch screens, where focus would raise the keyboard over the map.
  useEffect(() => {
    const el = nameRef.current;
    if (!el || el.value !== NEW_SPOT_NAME || window.matchMedia("(pointer: coarse)").matches) return;
    el.focus();
    el.select();
  }, []);

  // Escape closes the date picker before it closes the place.
  useEscapeKey(() => setPicking(false), picking);

  if (!spot) return null;

  const onPhotoChosen = async (file: File | undefined) => {
    if (!file) return;
    try {
      // Downscale before storing: a raw phone photo is several MB of base64 and
      // would blow the browser's storage budget on its own.
      update(spot.id, { photo: await downscaleImage(file) });
    } catch (err) {
      notify({
        tag: "photo",
        kind: "error",
        text: `Couldn't add that photo. ${err instanceof Error ? err.message : ""}`.trim(),
      });
    }
  };

  // Delete is undoable from the toast: the place goes back where it was in the list.
  const onDelete = () => {
    const snapshot = spot;
    const index = useTripStore.getState().spots.findIndex((x) => x.id === snapshot.id);
    remove(snapshot.id); // also closes it
    showToast(`Deleted “${snapshot.name}”`, {
      action: { label: "Undo", onClick: () => useTripStore.getState().addSpot(snapshot, index) },
    });
  };

  const onSheetDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 120 || info.velocity.y > 600) close();
  };

  const scheduled = spot.scheduledFor ? new Date(spot.scheduledFor) : undefined;
  const today = startOfToday();
  const visited = spot.status === "completed";
  const gallery = spot.gallery ?? [];
  const hasReview = Boolean(spot.rating || spot.review || gallery.length);
  const packed = spot.packingList.filter((i) => i.done).length;
  const todone = spot.todoList.filter((i) => i.done).length;

  const deleteButton = (
    <button
      type="button"
      onClick={onDelete}
      aria-label="Delete place"
      title="Delete (you can undo)"
      className="btn btn-ghost btn-sm btn-icon hover:bg-danger-tint hover:text-danger">
      <Trash2 className="size-4" />
    </button>
  );

  const body = (
    <div className="px-4 pb-5 pt-4">
      {/* Photo */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          void onPhotoChosen(e.target.files?.[0]);
          e.target.value = ""; // so the same file can be picked again after Remove
        }}
      />
      {spot.photo ? (
        <div className="group relative overflow-hidden rounded-xl bg-sand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={spot.photo} alt={`Photo of ${spot.name}`} className="aspect-[16/10] w-full object-cover" />
          <div className="absolute right-2 top-2 flex gap-1.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
            <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-outline btn-sm border-transparent shadow-sm">
              Replace
            </button>
            <button
              type="button"
              onClick={() => update(spot.id, { photo: undefined })}
              aria-label="Remove photo"
              title="Remove photo"
              className="btn btn-outline btn-sm btn-icon border-transparent text-danger shadow-sm">
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="flex h-[68px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line-2 text-[13px] text-ink-3 transition-colors hover:border-ink-3 hover:bg-sand hover:text-ink-2">
          <ImagePlus className="size-4" />
          Add a photo
        </button>
      )}

      {/* Name */}
      <div className="mt-4 flex items-center gap-2 text-xs text-ink-3">
        <CategoryBadge category={spot.category} visited={visited} size="sm" />
        <span className="truncate">{[CATEGORIES[spot.category].label, spot.district].filter(Boolean).join(" · ")}</span>
      </div>
      <textarea
        ref={nameRef}
        rows={1}
        value={spot.name}
        onChange={(e) => update(spot.id, { name: e.target.value.replace(/\n/g, " ") })}
        // A place must keep a name: it labels its row, its hover card and its review.
        onBlur={(e) => { if (!e.target.value.trim()) update(spot.id, { name: UNTITLED_SPOT_NAME }); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
        }}
        aria-label="Place name"
        className="-mx-1.5 mt-1 block w-[calc(100%+0.75rem)] resize-none overflow-hidden rounded-md bg-transparent px-1.5 py-0.5 font-display text-[26px] font-semibold leading-[1.15] tracking-[-0.015em] text-ink outline-none transition-colors hover:bg-sand focus:bg-sand"
      />
      <p className="mt-1 text-[11px] tabular-nums text-ink-3">{coordText(spot.lat, spot.lng)}</p>

      {/* What it is and how you get there */}
      <Section label="Category">
        <div role="radiogroup" aria-label="Category" className="grid grid-cols-4 gap-1.5">
          {Category.options.map((c) => {
            const { label, color, icon: Icon } = CATEGORIES[c];
            const on = spot.category === c;
            return (
              <button key={c} type="button" role="radio" aria-checked={on} onClick={() => update(spot.id, { category: c })} className="tile">
                <Icon className="size-4" style={on ? { color } : undefined} />
                {label}
              </button>
            );
          })}
        </div>
      </Section>

      <Section label="Getting there">
        <div role="radiogroup" aria-label="Getting there" className="grid grid-cols-5 gap-1.5">
          {Transport.options.map((t) => {
            const { label, icon: Icon } = TRANSPORTS[t];
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={spot.transport === t}
                onClick={() => update(spot.id, { transport: t })}
                className="tile">
                <Icon className="size-4" />
                {label}
              </button>
            );
          })}
        </div>
      </Section>

      {/* The plan */}
      <Section label="When">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setPicking((p) => !p)}
            aria-expanded={picking}
            className="field min-w-0 flex-1 gap-2 px-2.5 text-left">
            <CalendarDays className="size-4 shrink-0 text-ink-3" />
            <span className={scheduled ? "truncate" : "truncate text-ink-3"}>
              {scheduled ? format(scheduled, "EEEE, d MMMM yyyy") : "Pick a date"}
            </span>
          </button>
          {scheduled && (
            <button
              type="button"
              onClick={() => { update(spot.id, { scheduledFor: null }); setPicking(false); }}
              aria-label="Clear the date"
              title="Clear the date"
              className="btn btn-outline btn-icon shrink-0">
              <X className="size-4" />
            </button>
          )}
        </div>
        {picking && (
          <div className="rdp-vazhi mt-1.5 flex justify-center rounded-lg border border-line bg-white p-2">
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
      </Section>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label mb-1.5 block">Going with</span>
          <select
            value={spot.companion ?? ""}
            onChange={(e) => {
              const v = Companion.safeParse(e.target.value);
              update(spot.id, { companion: v.success ? v.data : undefined });
            }}
            className={`field ${spot.companion ? "" : "text-ink-3"}`}>
            <option value="">Not decided</option>
            {Companion.options.map((c) => (
              <option key={c} value={c}>{COMPANIONS[c].label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label mb-1.5 block">Budget</span>
          <span className="field gap-1.5 px-2.5">
            <IndianRupee className="size-3.5 shrink-0 text-ink-3" />
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={spot.budget ?? ""}
              onChange={(e) => {
                const n = Number(e.target.value);
                update(spot.id, { budget: e.target.value === "" || !Number.isFinite(n) ? undefined : Math.max(0, n) });
              }}
              placeholder="2500"
              aria-label="Budget in rupees"
              className="min-w-0 flex-1 bg-transparent tabular-nums"
            />
          </span>
        </label>
      </div>

      <Section label="Notes">
        <textarea
          placeholder="Opening hours, what to try, who told you about it…"
          aria-label="Notes"
          value={spot.notes ?? ""}
          onChange={(e) => update(spot.id, { notes: e.target.value })}
          className="field min-h-[76px] resize-y"
        />
      </Section>

      {/* Distances: as the crow flies, not a route */}
      {(currentLocation || activeHome) && (
        <Section label="Distance" aside="straight line">
          <dl className="flex gap-1.5">
            {currentLocation && (
              <Stat
                icon={LocateFixed}
                value={formatKm(haversineKm([currentLocation.lng, currentLocation.lat], [spot.lng, spot.lat]))}
                label="from you"
              />
            )}
            {activeHome && (
              <Stat
                icon={House}
                value={formatKm(haversineKm([activeHome.lng, activeHome.lat], [spot.lng, spot.lat]))}
                label={`from ${activeHome.name}`}
              />
            )}
          </dl>
        </Section>
      )}

      <Section label="Things to pack" aside={spot.packingList.length ? `${packed} of ${spot.packingList.length}` : undefined}>
        <TodoList
          label="Things to pack"
          items={spot.packingList}
          onChange={(next) => update(spot.id, { packingList: next })}
          placeholder="Sunscreen, power bank…"
        />
      </Section>

      <Section label="To do there" aside={spot.todoList.length ? `${todone} of ${spot.todoList.length}` : undefined}>
        <TodoList
          label="To do there"
          items={spot.todoList}
          onChange={(next) => update(spot.id, { todoList: next })}
          placeholder="Try the filter coffee, catch the sunset…"
        />
      </Section>

      {/* How it went */}
      {visited && hasReview && (
        <section className="mt-5 rounded-xl border border-line bg-white p-3">
          <div className="flex items-center justify-between">
            <h3 className="label">Your review</h3>
            <button type="button" onClick={() => setReviewing(spot.id)} className="rounded text-xs font-medium text-brand hover:underline">
              Edit
            </button>
          </div>
          {spot.rating ? (
            <div className="mt-1.5 flex gap-0.5" role="img" aria-label={`${spot.rating} out of 5`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className={`size-4 ${n <= (spot.rating ?? 0) ? "fill-turmeric text-turmeric" : "text-line-2"}`} />
              ))}
            </div>
          ) : null}
          {spot.review && <p className="mt-2 text-[13px] leading-relaxed text-ink-2">{spot.review}</p>}
          {gallery.length > 0 && (
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {gallery.slice(0, 6).map((u, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={u} alt="" className="aspect-square w-full rounded-md object-cover" />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );

  const footer = (
    <footer className="shrink-0 border-t border-line bg-paper p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {visited ? (
        <div className="flex items-center gap-1.5">
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[13px] font-medium text-leaf">
            <Check className="size-4 shrink-0" strokeWidth={2.6} />
            <span className="truncate">
              Visited{spot.completedAt ? ` on ${format(new Date(spot.completedAt), "d MMM yyyy")}` : ""}
            </span>
          </p>
          {!hasReview && (
            <button type="button" onClick={() => setReviewing(spot.id)} className="btn btn-outline btn-sm">
              <Star className="size-3.5" /> Add a review
            </button>
          )}
          <button
            type="button"
            onClick={() => toggle(spot.id)}
            aria-label="Mark as not visited"
            title="Mark as not visited yet"
            className="btn btn-ghost btn-sm btn-icon">
            <RotateCcw className="size-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => markCompleted(spot.id)} // also opens the review
          title="Mark as visited and say how it went"
          className="btn btn-solid w-full">
          <Check className="size-4" /> Mark as visited
        </button>
      )}
    </footer>
  );

  if (variant === "sheet") {
    return (
      <motion.aside
        initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        // Only the handle starts a drag, so the sheet's own content still scrolls.
        drag="y" dragControls={dragControls} dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={onSheetDragEnd}
        aria-label={`Details for ${spot.name}`}
        className="pointer-events-auto fixed inset-x-0 bottom-0 z-20 flex max-h-[68dvh] flex-col rounded-t-2xl border-t border-line bg-paper shadow-[0_-10px_30px_-12px_rgb(31_28_24/0.4)]">
        <div
          onPointerDown={(e) => dragControls.start(e)}
          className="flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-2 active:cursor-grabbing"
          aria-hidden>
          <span className="h-1 w-10 rounded-full bg-line-2" />
        </div>
        <div className="flex shrink-0 items-center justify-between px-2 pb-1">
          {deleteButton}
          <button type="button" onClick={close} aria-label="Close" className="btn btn-ghost btn-sm btn-icon">
            <X className="size-4" />
          </button>
        </div>
        <div className="scroll-area min-h-0 flex-1 overflow-y-auto">{body}</div>
        {footer}
      </motion.aside>
    );
  }

  return (
    <div role="region" aria-label={`Details for ${spot.name}`} className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between border-y border-line px-2 py-1.5">
        <button type="button" onClick={close} className="btn btn-ghost btn-sm">
          <ArrowLeft className="size-4" /> All places
        </button>
        {deleteButton}
      </div>
      <div className="scroll-area min-h-0 flex-1 overflow-y-auto">{body}</div>
      {footer}
    </div>
  );
}

function Section({ label, aside, children }: { label: string; aside?: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <h3 className="label">{label}</h3>
        {aside && <span className="text-xs tabular-nums text-ink-3">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({ icon: Icon, value, label }: { icon: LucideIcon; value: string; label: string }) {
  return (
    // Term first in the markup, value first on screen.
    <div className="flex min-w-0 flex-1 flex-col-reverse rounded-lg bg-sand px-3 py-2">
      <dt className="mt-0.5 flex items-center gap-1 text-xs text-ink-3">
        <Icon className="size-3 shrink-0" />
        <span className="truncate">{label}</span>
      </dt>
      <dd className="text-[17px] font-semibold leading-tight tabular-nums text-ink">{value}</dd>
    </div>
  );
}
