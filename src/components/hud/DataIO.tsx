"use client";

import { useRef, useState } from "react";
import { Download, HardDriveDownload, Upload } from "lucide-react";
import { useTripStore } from "@/lib/store";
import { useOutsideClick } from "@/lib/useOutsideClick";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Save the trip to a JSON file, or load one (added to, or in place of, the
 * current trip). Lives in the panel's footer; opens upward.
 */
export function DataIO() {
  const exportData = useTripStore((s) => s.exportData);
  const importData = useTripStore((s) => s.importData);
  const showToast = useTripStore((s) => s.showToast);
  const spotsCount = useTripStore((s) => s.spots.length);
  const homesCount = useTripStore((s) => s.homes.length);

  const fileRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [importMode, setImportMode] = useState<"replace" | "merge">("merge");
  useOutsideClick(rootRef, () => setOpen(false), open);

  const handleExport = () => {
    const blob = new Blob([exportData()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vazhi-trip-${new Date().toISOString().slice(0, 10)}.json`;
    a.style.display = "none";
    // Some browsers ignore clicks on anchors that are not in the document, and
    // revoking the URL synchronously can cancel the download before it starts.
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    showToast(`Saved ${plural(spotsCount, "place")} and ${plural(homesCount, "home")} to a file`);
    setOpen(false);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so picking the same file again still fires onChange
    if (!file) return;
    try {
      const text = await file.text();
      // Snapshot first, so the import — Replace especially — can be undone from the toast.
      const { spots, homes, activeHomeId, currentLocation } = useTripStore.getState();
      const res = importData(text, importMode);
      if (!res.ok) {
        showToast(res.error, { tone: "error" });
        return;
      }

      const skipped = res.skippedSpots + res.skippedHomes;
      const parts =
        importMode === "merge" && res.spots + res.homes === 0
          ? ["Nothing new in that file: your trip already has everything in it"]
          : [`${importMode === "replace" ? "Replaced your trip with" : "Added"} ${plural(res.spots, "place")} and ${plural(res.homes, "home")}`];
      if (skipped) parts.push(`${plural(skipped, "unreadable record")} skipped`);

      showToast(parts.join(" · "), {
        duration: 15_000,
        action: {
          label: "Undo",
          onClick: () =>
            useTripStore.setState({
              spots, homes, activeHomeId, currentLocation,
              selectedId: null, reviewingId: null, hovered: null, peekId: null,
            }),
        },
      });
      setOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't read that file", { tone: "error" });
    }
  };

  return (
    <div ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Save your trip to a file, or load one"
        className="btn btn-ghost w-full">
        <HardDriveDownload className="size-4 shrink-0" />
        <span className="truncate">Backup</span>
      </button>

      {open && (
        <div className="panel pop-up absolute inset-x-2 bottom-full z-30 mb-1.5 p-3">
          <h3 className="text-[13px] font-semibold text-ink">Backup</h3>
          <p className="mt-0.5 text-xs leading-snug text-ink-3">
            Your trip is kept in this browser. A file lets you keep a copy or move it to another device.
          </p>

          <button type="button" onClick={handleExport} className="btn btn-outline mt-2.5 w-full justify-between">
            <span className="flex items-center gap-1.5">
              <Download className="size-4" /> Save to a file
            </span>
            <span className="text-xs font-normal text-ink-3">
              {plural(spotsCount, "place")}, {plural(homesCount, "home")}
            </span>
          </button>

          <div className="mt-3 border-t border-line pt-3">
            <p className="label">Load a file</p>
            <div className="seg mt-1.5">
              <button type="button" aria-pressed={importMode === "merge"} onClick={() => setImportMode("merge")}>
                Add to my trip
              </button>
              <button type="button" aria-pressed={importMode === "replace"} onClick={() => setImportMode("replace")}>
                Replace my trip
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-snug text-ink-3">
              {importMode === "merge"
                ? "Adds the places and homes you don't have yet. Nothing is removed."
                : "Swaps your whole trip for the file. You can undo it straight after."}
            </p>
            <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-outline mt-2 w-full">
              <Upload className="size-4" /> Choose a file…
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={handleFile} />
          </div>
        </div>
      )}
    </div>
  );
}
