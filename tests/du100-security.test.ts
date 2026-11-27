import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

process.env.JWT_SECRET = "test-jwt-secret-min-16-chars";
process.env.ENCRYPT_SECRET = "test-encrypt-secret-min-16";
process.env.NODE_ENV = "test";

const mockUserFindOne = jest.fn();
const mockUserUpdate = jest.fn();
const mockUserCreate = jest.fn();
const mockBookmarkFindAll = jest.fn();
const mockBookmarkFindOne = jest.fn();
const mockBookmarkCreate = jest.fn();
const mockMovieProgressFindAndCountAll = jest.fn();

jest.mock("../src/models/user.model", () => ({
  __esModule: true,
  default: {
    findOne: (...args: unknown[]) => mockUserFindOne(...args),
    update: (...args: unknown[]) => mockUserUpdate(...args),
    create: (...args: unknown[]) => mockUserCreate(...args),
  },
}));

jest.mock("../src/models/bookmark.model", () => ({
  __esModule: true,
  default: {
    findAll: (...args: unknown[]) => mockBookmarkFindAll(...args),
    findOne: (...args: unknown[]) => mockBookmarkFindOne(...args),
    create: (...args: unknown[]) => mockBookmarkCreate(...args),
  },
}));

jest.mock("../src/models/movieprogress", () => ({
  __esModule: true,
  default: {
    findAndCountAll: (...args: unknown[]) => mockMovieProgressFindAndCountAll(...args),
  },
}));

jest.mock("../src/models/user-token.model", () => ({
  __esModule: true,
  default: { findOne: jest.fn(), create: jest.fn(), update: jest.fn(), destroy: jest.fn() },
}));

jest.mock("../src/provider/send-mail", () => ({
  sendForgotEmail: jest.fn(),
}));

jest.mock("../src/util/dbConn", () => {
  const stubModel = {
    findOne: jest.fn(),
    findAll: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    destroy: jest.fn(),
    findAndCountAll: jest.fn(),
    sync: jest.fn(),
  };
  return {
    __esModule: true,
    default: {
      define: jest.fn(() => stubModel),
      sync: jest.fn(),
      authenticate: jest.fn(),
    },
  };
});

import { createApp } from "../src/create-app";

function tokenFor(userId: string) {
  return jwt.sign({ user: { _id: userId } }, process.env.JWT_SECRET!, {
    expiresIn: "1h",
  });
}

describe("DU-100 API hardening", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("auth / login JWT", () => {
    it("returns accessToken on successful login", async () => {
      const app = createApp();
      const hash = await bcrypt.hash("password123", 10);
      mockUserFindOne.mockResolvedValue({
        dataValues: { id: "42", email: "a@test.com", username: "alice", password: hash },
        password: hash,
      });

      const res = await request(app)
        .post("/user/login")
        .send({ email: "a@test.com", password: "password123" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toBeTruthy();
      const decoded: any = jwt.verify(res.body.data.accessToken, process.env.JWT_SECRET!);
      expect(decoded.user._id).toBe("42");
    });

    it("rejects protected routes without Authorization", async () => {
      const app = createApp();
      const res = await request(app).get("/user/prefs");
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("ERR_ACCESS_TOKEN_MISSING");
    });
  });

  describe("bookmark ownership", () => {
    it("scopes GET bookmarks to JWT user only", async () => {
      const app = createApp();
      mockBookmarkFindAll.mockResolvedValue([{ id: 1, user_id: "7" }]);

      const res = await request(app)
        .get("/bookmark?userId=999")
        .set("Authorization", `Bearer ${tokenFor("7")}`);

      expect(res.status).toBe(200);
      expect(mockBookmarkFindAll).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ user_id: "7" }),
        })
      );
    });

    it("returns 403 for invalid token on bookmark routes", async () => {
      const app = createApp();
      const res = await request(app)
        .get("/bookmark")
        .set("Authorization", "Bearer not-a-jwt");
      expect(res.status).toBe(403);
    });
  });

  describe("mediaprogress ownership", () => {
    it("scopes continue-watching list to authenticated user", async () => {
      const app = createApp();
      mockMovieProgressFindAndCountAll.mockResolvedValue({ rows: [], count: 0 });

      const res = await request(app)
        .get("/mediaprogress")
        .set("Authorization", `Bearer ${tokenFor("55")}`);

      expect(res.status).toBe(200);
      expect(mockMovieProgressFindAndCountAll).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { user_id: "55" },
        })
      );
    });
  });

  describe("update-userdetail from JWT only", () => {
    it("updates the JWT subject, ignoring body userId", async () => {
      const app = createApp();
      mockUserFindOne
        .mockResolvedValueOnce({ id: "3", username: "old" })
        .mockResolvedValueOnce({ id: "3", username: "newname" });
      mockUserUpdate.mockResolvedValue([1]);

      const res = await request(app)
        .post("/user/update-userdetail")
        .set("Authorization", `Bearer ${tokenFor("3")}`)
        .send({ userId: "999", newUsername: "newname" });

      expect(res.status).toBe(200);
      expect(mockUserUpdate).toHaveBeenCalledWith(
        { username: "newname" },
        { where: { id: "3" } }
      );
    });
  });

  describe("user prefs GET/PUT + validation", () => {
    it("GET returns prefs for authenticated user", async () => {
      const app = createApp();
      mockUserFindOne.mockResolvedValue({
        locale: "fr",
        show_continue_watching_on_home: true,
        toJSON() {
          return { locale: "fr", show_continue_watching_on_home: true };
        },
      });

      const res = await request(app)
        .get("/user/prefs")
        .set("Authorization", `Bearer ${tokenFor("1")}`);

      expect(res.status).toBe(200);
      expect(res.body.data.locale).toBe("fr");
      expect(res.body.data.showContinueWatchingOnHome).toBe(true);
    });

    it("PUT rejects empty patch", async () => {
      const app = createApp();
      const res = await request(app)
        .put("/user/prefs")
        .set("Authorization", `Bearer ${tokenFor("1")}`)
        .send({});

      expect(res.status).toBeGreaterThanOrEqual(400);
    });

    it("PUT persists locale and CW flag", async () => {
      const app = createApp();
      mockUserUpdate.mockResolvedValue([1]);
      mockUserFindOne.mockResolvedValue({
        locale: "es",
        show_continue_watching_on_home: false,
        toJSON() {
          return { locale: "es", show_continue_watching_on_home: false };
        },
      });

      const res = await request(app)
        .put("/user/prefs")
        .set("Authorization", `Bearer ${tokenFor("1")}`)
        .send({ locale: "es", showContinueWatchingOnHome: false });

      expect(res.status).toBe(200);
      expect(mockUserUpdate).toHaveBeenCalledWith(
        { locale: "es", show_continue_watching_on_home: false },
        { where: { id: "1" } }
      );
    });
  });

  describe("CORS allowlist", () => {
    it("allows configured origin", async () => {
      const app = createApp({
        corsOrigins: ["https://donkey.example"],
        nodeEnv: "production",
      });

      const res = await request(app)
        .options("/user/login")
        .set("Origin", "https://donkey.example")
        .set("Access-Control-Request-Method", "POST");

      expect(res.headers["access-control-allow-origin"]).toBe(
        "https://donkey.example"
      );
    });

    it("blocks disallowed origin", async () => {
      const app = createApp({
        corsOrigins: ["https://donkey.example"],
        nodeEnv: "production",
      });

      const res = await request(app)
        .get("/user/login")
        .set("Origin", "https://evil.example");

      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.body?.error?.code || res.text).toMatch(/CORS blocked|ERR_INTERNAL/);
    });
  });
});
