"use client";

import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Star, X } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { downscaleImage } from "@/lib/images";
import { notify } from "@/lib/notices";
import { cx } from "@/lib/cx";

const RATING_WORDS = ["", "Not for me", "It was okay", "Good", "Really good", "Loved it"];

/** Rating, a few words and photos for a place you have been to. */
export function ReviewModal({ id }: { id: string }) {
  const spot = useTripStore((s) => s.spots.find((x) => x.id === id));
  const update = useTripStore((s) => s.updateSpot);
  const close = () => useTripStore.getState().setReviewing(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [rating, setRating] = useState<number>(spot?.rating ?? 0);
  const [hoverStar, setHoverStar] = useState<number>(0);
  const [review, setReview] = useState<string>(spot?.review ?? "");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!spot) return null;
  const gallery = spot.gallery ?? [];
  const editing = Boolean(spot.rating || spot.review);

  // Photos are saved as soon as they are added; the rating and text on "Save review".
  const addPhotos = async (files: File[]) => {
    const picked = files.filter((f) => f.type.startsWith("image/") || /\.hei[cf]$/i.test(f.name));
    if (!picked.length) return;
    setBusy(true);
    const urls: string[] = [];
    let failed = 0;
    // One at a time: decoding several 12 MP photos in parallel spikes memory on phones.
    for (const f of picked) {
      try {
        urls.push(await downscaleImage(f));
      } catch (err) {
        failed += 1;
        console.warn("[ReviewModal] photo skipped", err);
      }
    }
    if (urls.length) {
      // Re-read the gallery: another batch may have landed while these were encoding.
      const latest = useTripStore.getState().spots.find((x) => x.id === spot.id)?.gallery ?? [];
      update(spot.id, { gallery: [...latest, ...urls] });
    }
    if (failed) {
      notify({
        tag: "photo",
        kind: "error",
        text: `${failed} of ${picked.length} photo${picked.length === 1 ? "" : "s"} couldn't be added. The format may not be supported.`,
      });
    }
    setBusy(false);
  };

  const save = () => {
    update(spot.id, { rating: rating || undefined, review: review.trim() || undefined });
    close();
  };

  const shownRating = hoverStar || rating;

  return (
    <div
      // A press on the dimmed backdrop (not inside the card) closes without saving.
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
      className="pointer-events-auto fixed inset-0 z-[60] grid place-items-center bg-ink/45 p-4 sm:p-6">
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-title"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="panel flex max-h-[88dvh] w-full max-w-[440px] flex-col overflow-hidden rounded-2xl">
        <header className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <p className="text-xs text-ink-3">{editing ? "Your review" : "Marked as visited"}</p>
            <h2 id="review-title" className="mt-1 font-display text-[23px] font-semibold leading-[1.15] tracking-[-0.015em] text-ink">
              How was {spot.name}?
            </h2>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="btn btn-ghost btn-sm btn-icon -mr-1.5 -mt-1.5 shrink-0">
            <X className="size-4" />
          </button>
        </header>

        <div className="scroll-area min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4">
          {/* Stars */}
          <div className="flex items-center gap-3">
            <div className="flex gap-1" onMouseLeave={() => setHoverStar(0)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHoverStar(n)}
                  // Clicking the current rating again clears it.
                  onClick={() => setRating(rating === n ? 0 : n)}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  aria-pressed={rating === n}
                  className="rounded-md p-0.5">
                  <Star
                    className={cx("size-8 transition-colors", n <= shownRating ? "fill-turmeric text-turmeric" : "text-line-2")}
                    strokeWidth={1.6}
                  />
                </button>
              ))}
            </div>
            <span className="text-[13px] text-ink-2" aria-live="polite">{RATING_WORDS[shownRating]}</span>
          </div>

          {/* Review */}
          <textarea
            value={review}
            onChange={(e) => setReview(e.target.value)}
            placeholder="What will you remember about it?"
            aria-label="Your review"
            className="field mt-4 min-h-[104px] resize-y"
          />

          {/* Photos: also a drop target for image files */}
          <section
            className="mt-4"
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void addPhotos(Array.from(e.dataTransfer.files));
            }}>
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="label">Photos</h3>
              {gallery.length > 0 && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  className="flex items-center gap-1.5 rounded text-xs font-medium text-brand hover:underline disabled:opacity-60">
                  {busy ? <LoaderCircle className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                  {busy ? "Adding…" : "Add more"}
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                void addPhotos(Array.from(e.target.files ?? []));
                e.target.value = ""; // so the same file can be picked again
              }}
            />
            {gallery.length > 0 ? (
              <div className={cx("grid grid-cols-3 gap-2 rounded-lg", dragging && "outline-2 outline-offset-4 outline-brand")}>
                {gallery.map((url, i) => (
                  <div key={i} className="group relative aspect-square overflow-hidden rounded-lg bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={`Photo ${i + 1} of ${spot.name}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => update(spot.id, { gallery: gallery.filter((_, j) => j !== i) })}
                      aria-label={`Remove photo ${i + 1}`}
                      className="absolute right-1 top-1 grid size-6 place-items-center rounded-md bg-ink/70 text-white opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className={cx(
                  "flex h-[84px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed text-[13px] transition-colors",
                  dragging
                    ? "border-brand bg-brand-tint text-brand"
                    : "border-line-2 text-ink-3 hover:border-ink-3 hover:bg-sand hover:text-ink-2",
                )}>
                {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                {busy ? "Adding…" : "Drop photos here, or click to choose"}
              </button>
            )}
          </section>
        </div>

        <footer className="flex shrink-0 justify-end gap-2 border-t border-line px-5 py-3">
          <button type="button" onClick={close} className="btn btn-ghost">
            {editing ? "Cancel" : "Skip for now"}
          </button>
          <button type="button" onClick={save} className="btn btn-solid">
            Save review
          </button>
        </footer>
      </motion.div>
    </div>
  );
}
