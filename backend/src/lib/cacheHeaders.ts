import type { NextFunction, Request, Response } from "express";

// For public reads that are the same for everyone: lets the browser reuse a good answer for `seconds`,
// and serve it a little longer while it fetches a fresh one. Errors are never kept.
export function publicFor(seconds: number) {
  return (_req: Request, res: Response, next: NextFunction) => {
    const json = res.json.bind(res);
    res.json = (body: unknown) => {
      res.setHeader("Cache-Control", res.statusCode < 400 ? `public, max-age=${seconds}, stale-while-revalidate=${seconds * 2}` : "no-store");
      return json(body);
    };
    next();
  };
}
