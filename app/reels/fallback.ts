// What to tell a player whose filming couldn't start, and whether the replay video is still on offer.

export function reelFallback(errorName: string): { message: string; replay: boolean } {
  switch (errorName) {
    case "NotAllowedError":
    case "SecurityError":
      return { message: "The camera is blocked for TopPic. Allow it in your browser settings, or make a replay video instead.", replay: true };
    case "NotFoundError":
    case "OverconstrainedError":
      return { message: "No camera found. You can make a replay video instead.", replay: true };
    case "NotReadableError":
    case "AbortError":
      return { message: "The camera is busy in another app. Close it and try again, or make a replay video.", replay: true };
    case "NoRecorder":
      return { message: "This browser can't make videos. Try Safari on iPhone or Chrome.", replay: false };
    default:
      return { message: "Filming didn't start. You can make a replay video instead.", replay: true };
  }
}
