// What to tell a player whose filming couldn't start. The game itself carries on either way.

export function reelFallback(errorName: string): string {
  switch (errorName) {
    case "NotAllowedError":
    case "SecurityError":
      return "The camera is blocked for TopPic. Allow it in your browser settings and try again.";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No camera found on this device.";
    case "NotReadableError":
    case "AbortError":
      return "The camera is busy in another app. Close it and try again.";
    case "NoRecorder":
      return "This browser can't make videos. Try Safari on iPhone or Chrome.";
    default:
      return "Filming didn't start. Try again.";
  }
}
