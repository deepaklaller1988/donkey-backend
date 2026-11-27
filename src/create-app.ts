import express from "express";
import cors from "cors";

import errorMiddleware from "./middleware/error";
import setInterface from "./middleware/interface";
import userRouter from "./router/user";
import bookmarkRouter from "./router/bookmark";
import ratingRouter from "./router/rating";
import countingRouter from "./router/socialcount";
import mediaProgressRouter from "./router/movieprogress";
import cachedRouter from "./router/cached";
import proxyRouter from "./router/proxy";

export type CreateAppOptions = {
  corsOrigins?: string[];
  nodeEnv?: string;
};

export function createApp(options: CreateAppOptions = {}) {
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? "development";

  const defaultLocalOrigins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
  ];

  const envOrigins =
    options.corsOrigins ??
    (process.env.CORS_ORIGINS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

  const allowlist =
    envOrigins.length > 0
      ? envOrigins
      : nodeEnv === "production"
        ? []
        : defaultLocalOrigins;

  const app = express();
  app.use(express.json({ limit: "2450mb" }));
  app.use(express.urlencoded({ extended: false }));

  const corsOptions = {
    origin: function (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
      if (!origin) {
        return callback(null, true);
      }
      if (allowlist.length === 0) {
        return callback(null, true);
      }
      if (allowlist.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  };

  app.use(setInterface);
  app.use(cors(corsOptions));

  app.use("/user", userRouter);
  app.use("/bookmark", bookmarkRouter);
  app.use("/rating", ratingRouter);
  app.use("/socialcount", countingRouter);
  app.use("/mediaprogress", mediaProgressRouter);
  app.use("/cached", cachedRouter);
  app.use("/proxy", proxyRouter);

  app.use(errorMiddleware);

  return app;
}
