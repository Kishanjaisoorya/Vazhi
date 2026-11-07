"use client";

import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { ImagePlus, PartyPopper, Star, X } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { downscaleImage } from "@/lib/images";
import { notify } from "@/lib/notices";

export function ReviewModal({ id }: { id: string }) {
  const spot = useTripStore((s) => s.spots.find((x) => x.id === id));
  const update = useTripStore((s) => s.updateSpot);
  const close = () => useTripStore.getState().setReviewing(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [rating, setRating] = useState<number>(spot?.rating ?? 0);
  const [hoverStar, setHoverStar] = useState<number>(0);
  const [review, setReview] = useState<string>(spot?.review ?? "");

  if (!spot) return null;
  const gallery = spot.gallery ?? [];

  const onPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const picked = Array.from(files);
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
        text: `${failed} of ${picked.length} photo${picked.length === 1 ? "" : "s"} couldn't be added (unsupported format?).`,
      });
    }
  };

  const save = () => {
    update(spot.id, { rating, review });
    close();
  };

  return (
    <div className="pointer-events-auto absolute inset-0 z-30 grid place-items-center bg-black/40 backdrop-blur-sm p-6">
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="glass max-w-md w-full max-h-[88vh] overflow-y-auto p-6">
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 grid place-items-center shadow-lg shadow-emerald-500/30">
              <PartyPopper className="size-5 text-white" />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold">Trip Completed</div>
              <h2 className="text-lg font-semibold text-gray-900">How was {spot.name}?</h2>
            </div>
          </div>
          <button onClick={close} className="rounded-full p-1.5 hover:bg-gray-100 text-gray-600">
            <X className="size-4" />
          </button>
        </header>

        {/* Stars */}
        <section className="mt-6">
          <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">Your rating</div>
          <div className="flex gap-1.5" onMouseLeave={() => setHoverStar(0)}>
            {[1, 2, 3, 4, 5].map((n) => {
              const active = n <= (hoverStar || rating);
              return (
                <button
                  key={n}
                  onMouseEnter={() => setHoverStar(n)}
                  onClick={() => setRating(n)}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  className="transition-transform hover:scale-110">
                  <Star
                    className={`size-8 transition-colors ${active ? "fill-amber-400 text-amber-400" : "fill-transparent text-gray-300"}`}
                  />
                </button>
              );
            })}
          </div>
        </section>

        {/* Review */}
        <section className="mt-5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold mb-2">Your review</div>
          <textarea
            value={review}
            onChange={(e) => setReview(e.target.value)}
            placeholder="What made this trip memorable?"
            className="w-full min-h-[100px] bg-gray-100 text-gray-900 placeholder-gray-400 rounded-lg p-3 text-sm outline-none resize-none focus:bg-gray-50 focus:ring-2 focus:ring-amber-300"
          />
        </section>

        {/* Gallery */}
        <section className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[10px] uppercase tracking-[0.14em] text-gray-500 font-semibold">Photos</div>
            <button
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 text-xs text-amber-600 hover:text-amber-700 font-medium">
              <ImagePlus className="size-3.5" /> Add
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => onPhotos(e.target.files)}
          />
          {gallery.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {gallery.map((url, i) => (
                <div key={i} className="relative group aspect-square rounded-lg overflow-hidden bg-gray-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`Trip photo ${i + 1}`} className="w-full h-full object-cover" />
                  <button
                    onClick={() => update(spot.id, { gallery: gallery.filter((_, j) => j !== i) })}
                    className="absolute top-1 right-1 rounded-full bg-black/60 text-white p-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="w-full h-24 rounded-lg border-2 border-dashed border-gray-300 text-gray-500 hover:border-amber-400 hover:text-amber-600 hover:bg-amber-50 transition-colors flex flex-col items-center justify-center gap-1.5 text-xs">
              <ImagePlus className="size-5" />
              Drop or click to add trip photos
            </button>
          )}
        </section>

        <footer className="mt-6 flex gap-2">
          <button
            onClick={close}
            className="flex-1 rounded-xl py-2.5 text-sm font-medium bg-gray-100 text-gray-700 hover:bg-gray-200">
            Skip for now
          </button>
          <button
            onClick={save}
            className="flex-1 rounded-xl py-2.5 text-sm font-semibold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30 hover:from-amber-600 hover:to-orange-600">
            Save review
          </button>
        </footer>
      </motion.div>
    </div>
  );
}
