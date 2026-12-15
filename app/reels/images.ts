// Pictures for the reel canvas. A picture drawn from another site without CORS would taint the canvas and stop the recording,
// so pictures come through Next's image route on TopPic's own origin, and only from the hosts the games use.

export const REEL_IMAGE_HOSTS = ["thumb.wikimedia.org", "upload.wikimedia.org", "cdn.jsdelivr.net", "flagcdn.com", "s4.anilist.co", "raw.githubusercontent.com", "static.wikia.nocookie.net", "images.openfoodfacts.org", "images.openbeautyfacts.org", "images.openproductsfacts.org", "images.openpetfoodfacts.org"];

/** The same-origin address to draw `src` from, or null when it can't be drawn safely. `w` must be one of Next's image sizes. */
export function canvasImageUrl(src: string | null | undefined, w = 256): string | null {
  if (!src) return null;
  let u: URL;
  try {
    u = new URL(src);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !REEL_IMAGE_HOSTS.includes(u.hostname)) return null;
  return `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`;
}

/** Loads a picture for the canvas; null if it fails, so the caller draws the name instead. */
export function loadReelImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
