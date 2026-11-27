import { Router, Request, Response } from "express";

const router = Router();

async function forward(
  res: Response,
  targetUrl: string,
  headers: Record<string, string>
) {
  try {
    const upstream = await fetch(targetUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...headers,
      },
    });
    const contentType =
      upstream.headers.get("content-type") || "application/json";
    const body = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status);
    res.setHeader("Content-Type", contentType);
    // Do not leak upstream auth headers
    res.send(body);
  } catch (error: any) {
    console.error("Proxy upstream error:", targetUrl, error?.message || error);
    res.status(502).json({
      error: { code: "ERR_PROXY_UPSTREAM", message: "Upstream request failed" },
    });
  }
}

/** Strip path traversal / absolute URL tricks from proxy subpaths. */
function safePathAndQuery(url: string): string | null {
  if (!url || url.includes("://") || url.includes("\\")) return null;
  const normalized = url.replace(/\\/g, "/");
  const pathOnly = normalized.split("?")[0];
  if (pathOnly.split("/").some((seg) => seg === "..")) return null;
  return normalized.startsWith("/") ? normalized : `/${normalized}`;
}

/**
 * TMDB BFF — Authorization Bearer from TMDB_ACCESS_TOKEN (never exposed to clients).
 * Client: GET /proxy/tmdb/movie/popular?language=en-US
 */
router.use("/tmdb", async (req: Request, res: Response) => {
  const token = process.env.TMDB_ACCESS_TOKEN;
  if (!token) {
    return res.status(503).json({
      error: {
        code: "ERR_TMDB_NOT_CONFIGURED",
        message: "TMDB_ACCESS_TOKEN is not set",
      },
    });
  }
  const path = safePathAndQuery(req.url);
  if (!path) {
    return res.status(400).json({
      error: { code: "ERR_INVALID_PROXY_PATH", message: "Invalid path" },
    });
  }
  await forward(res, `https://api.themoviedb.org/3${path}`, {
    Authorization: `Bearer ${token}`,
  });
});

/**
 * Trakt BFF — trakt-api-key from TRAKT_CLIENT_ID (server-only).
 * Client: GET /proxy/trakt/movies/trending?limit=20
 */
router.use("/trakt", async (req: Request, res: Response) => {
  const clientId = process.env.TRAKT_CLIENT_ID;
  if (!clientId) {
    return res.status(503).json({
      error: {
        code: "ERR_TRAKT_NOT_CONFIGURED",
        message: "TRAKT_CLIENT_ID is not set",
      },
    });
  }
  const path = safePathAndQuery(req.url);
  if (!path) {
    return res.status(400).json({
      error: { code: "ERR_INVALID_PROXY_PATH", message: "Invalid path" },
    });
  }
  await forward(res, `https://api.trakt.tv${path}`, {
    "Content-Type": "application/json",
    "trakt-api-version": "2",
    "trakt-api-key": clientId,
  });
});

/**
 * MDBList BFF — apikey from MDBLIST_API_KEY (server-only).
 * Client: GET /proxy/mdblist/lists/14/items/?limit=450  (do not pass apikey)
 */
router.use("/mdblist", async (req: Request, res: Response) => {
  const apiKey = process.env.MDBLIST_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: {
        code: "ERR_MDBLIST_NOT_CONFIGURED",
        message: "MDBLIST_API_KEY is not set",
      },
    });
  }
  const path = safePathAndQuery(req.url);
  if (!path) {
    return res.status(400).json({
      error: { code: "ERR_INVALID_PROXY_PATH", message: "Invalid path" },
    });
  }
  const target = new URL(`https://api.mdblist.com${path}`);
  target.searchParams.delete("apikey");
  target.searchParams.set("apikey", apiKey);
  await forward(res, target.toString(), {
    "User-Agent":
      "Mozilla/5.0 (compatible; DonkeyProxy/1.0; +https://donkey.to)",
    Accept: "application/json",
  });
});

export default router;
