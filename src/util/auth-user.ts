import { Request } from "express";

/** JWT subject id set by accessControl (`req.user._id`). */
export function getAuthUserId(req: Request): string | undefined {
  console.log((req as any).user)
  const id = (req as any).user?._id;
  if (id === undefined || id === null || id === "") return undefined;
  return String(id);
}
