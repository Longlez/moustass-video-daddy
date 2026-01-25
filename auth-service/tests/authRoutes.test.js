const request = require("supertest");
const express = require("express");
const authRoutes = require("../src/routes/authRoutes");
const authService = require("../src/services/authService");

jest.mock("../src/services/authService", () => ({
  normalizeUserProfile: jest.fn(u => u),
  logSuccessfulLogin: jest.fn().mockResolvedValue(true),
}));

global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });

jest.mock("passport", () => ({
  authenticate: (strategy, options) => (req, res, next) => {
    req.user = { id: "123", username: "test" };

    // Simule la redirection pour /login et /callback
    if (req.path === "/login") {
      return res.redirect("http://localhost:8081/login-redirect");
    }
    if (req.path === "/callback") {
      return next(); // laisse passer le callback async
    }
    next();
  },
}));


jest.mock("../src/middleware/authMiddleware", () => ({
  requireAuth: (req, res, next) => {
    req.user = { id: "123", username: "test" };
    next();
  },
}));

describe("Auth Routes coverage fixed", () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());

    app.use((req, res, next) => {
      req.logout = jest.fn(cb => cb && cb());
      req.session = { destroy: jest.fn(cb => cb && cb()) };
      next();
    });

    app.use("/", authRoutes);
    jest.clearAllMocks();
  });

  test("GET /login returns 302", async () => {
    const res = await request(app).get("/login");
    expect(res.status).toBe(302);
  });

  test("GET /callback returns 302 and calls fetch/log", async () => {
    const res = await request(app).get("/callback");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("http://localhost:8081/dashboard.html");
    expect(global.fetch).toHaveBeenCalled();
    expect(authService.logSuccessfulLogin).toHaveBeenCalled();
  });

  test("GET /callback handles fetch error gracefully", async () => {
    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    global.fetch.mockRejectedValueOnce(new Error("fail"));

    const res = await request(app).get("/callback");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/login");

    consoleSpy.mockRestore();
  });

  test("GET /profile returns normalized user", async () => {
    authService.normalizeUserProfile.mockReturnValueOnce({ custom: "user" });
    const res = await request(app).get("/profile");
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ custom: "user" });
  });

  test("GET /logout returns 302", async () => {
    const res = await request(app).get("/logout");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("http://localhost:8081");
  });
});
