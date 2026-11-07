/**
 * Photo downscaling for storage.
 *
 * A phone photo is 3–10 MB; as a base64 data URL that is 4–13 MB, which blows
 * the ~5 MB localStorage budget on its own and bloats every export. Everything
 * the user picks goes through `downscaleImage` first: long edge capped at
 * 1280 px, EXIF orientation applied, re-encoded as JPEG at about quality 0.8
 * (stepping down a little if the result is still large).
 */

export const PHOTO_MAX_EDGE = 1280;
export const PHOTO_QUALITY = 0.8;
/** Soft cap on the stored data URL; JPEG quality steps down (to 0.5 at most) until it fits. */
export const PHOTO_MAX_DATA_URL_CHARS = 450_000;

export type DownscaleOptions = {
  maxEdge?: number;
  quality?: number;
  maxChars?: number;
};

type Decoded = ImageBitmap | HTMLImageElement;

/** Scale (w, h) down so the longer side is at most `maxEdge`; never upscales. */
export function fitWithin(w: number, h: number, maxEdge: number): { w: number; h: number } {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** Approximate decoded size in bytes of a base64 data URL. */
export function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  const payload = comma === -1 ? dataUrl : dataUrl.slice(comma + 1);
  return Math.floor((payload.length * 3) / 4);
}

/**
 * Load an image file and return a downscaled JPEG data URL.
 * Throws with a user-readable message when the browser cannot decode the file
 * (typically HEIC/HEIF outside Safari).
 */
export async function downscaleImage(file: Blob, opts: DownscaleOptions = {}): Promise<string> {
  const maxEdge = opts.maxEdge ?? PHOTO_MAX_EDGE;
  const startQuality = opts.quality ?? PHOTO_QUALITY;
  const maxChars = opts.maxChars ?? PHOTO_MAX_DATA_URL_CHARS;

  const source = await decode(file);
  try {
    const { w: sw, h: sh } = sizeOf(source);
    if (!sw || !sh) throw new Error("The image has no dimensions.");
    const { w, h } = fitWithin(sw, sh, maxEdge);

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas drawing is unavailable in this browser.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // JPEG has no alpha: give transparent PNGs a white backdrop rather than black.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);

    let quality = startQuality;
    let out = canvas.toDataURL("image/jpeg", quality);
    while (out.length > maxChars && quality > 0.5) {
      quality = Math.max(0.5, Math.round((quality - 0.1) * 10) / 10);
      out = canvas.toDataURL("image/jpeg", quality);
    }
    return out;
  } finally {
    if ("close" in source) source.close();
  }
}

function sizeOf(source: Decoded): { w: number; h: number } {
  if (source instanceof HTMLImageElement) return { w: source.naturalWidth, h: source.naturalHeight };
  return { w: source.width, h: source.height };
}

/**
 * Prefer createImageBitmap: it decodes off the main thread and, with
 * `imageOrientation: "from-image"`, bakes the EXIF rotation in so portrait
 * phone photos do not come out sideways. Older browsers reject that option
 * (TypeError) or lack the API, so fall back step by step to an <img>, which
 * modern engines also orient from EXIF.
 */
async function decode(file: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      /* option unsupported or decode failed — try without, then <img> */
    }
    try {
      return await createImageBitmap(file);
    } catch {
      /* fall through */
    }
  }
  return decodeWithImageElement(file);
}

function decodeWithImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      const name = file instanceof File ? file.name : "";
      const heic = /heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(name);
      reject(
        new Error(
          heic
            ? "This browser cannot read HEIC/HEIF photos. Convert it to JPEG first (on iPhone: Settings → Camera → Formats → Most Compatible)."
            : "The browser could not decode this image.",
        ),
      );
    };
    img.src = url;
  });
}
