// Getting a finished reel off the page: the phone's share sheet where it takes files, else a download.

export function shareMode(nav: { canShare?: (d: { files: File[] }) => boolean }, file: File): "share" | "download" {
  try {
    return nav.canShare?.({ files: [file] }) ? "share" : "download";
  } catch {
    return "download";
  }
}

export async function deliverReel(blob: Blob, name: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], name, { type: blob.type });
  if (shareMode(navigator, file) === "share") {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
      // Share refused for another reason: fall through to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
