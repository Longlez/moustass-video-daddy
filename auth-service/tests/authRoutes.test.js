process.env.METADATA_SERVICE_URL = "http://metadata-service:4000";

const request = require("supertest");
const express = require("express");
const authRoutes = require("../src/routes/authRoutes");
const authService = require("../src/services/authService");

// Mock authService
jest.mock("../src/services/authService", () => ({
  normalizeUserProfile: jest.fn(u => u),
  logSuccessfulLogin: jest.fn().mockResolvedValue(true),
}));

// Mock global fetch
global.fetch = jest.fn().mockResolvedValue({
  ok: true,
  json: async () => ({}),
});

// Mock passport
jest.mock("passport", () => ({
  authenticate: () => (req, res, next) => {
    if (req.path === "/login") {
      req.user = { id: "123", username: "test" };
      return res.redirect("http://localhost:8081/login-redirect");
    }
    if (req.path === "/callback") {
      if (!req.user) req.user = {};
      return next();
    }
    next();
  },
}));

// Mock middleware requireAuth
jest.mock("../src/middleware/authMiddleware", () => ({
  requireAuth: (req, res, next) => {
    req.user = { id: "123", username: "test" };
    next();
  },
}));

describe("Auth Routes", () => {
  let app;

  beforeEach(() => {
    app = express();
    app.disable('x-powered-by');
    app.use(express.json());

    app.use((req, res, next) => {
      req.logout = jest.fn(cb => cb && cb());
      req.session = { destroy: jest.fn(cb => cb && cb()) };
      next();
    });

    app.use("/", authRoutes);

    jest.clearAllMocks();
    global.fetch.mockClear();
  });

  test("GET /login returns 302", async () => {
    const res = await request(app).get("/login");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("http://localhost:8081/login-redirect");
  });

  test("GET /callback returns 302 and calls fetch/log (name defined)", async () => {
    const res = await request(app).get("/callback");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("http://localhost:8081/dashboard.html");
    expect(global.fetch).toHaveBeenCalled();
    expect(authService.logSuccessfulLogin).toHaveBeenCalled();
  });

  test("GET /callback uses given_name + family_name if name undefined", async () => {
    authService.normalizeUserProfile.mockReturnValueOnce({
      sub: "123",
      username: "test",
      name: undefined,
      given_name: "John",
      family_name: "Doe",
      email: "john@example.com",
    });

    const res = await request(app).get("/callback");

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("http://localhost:8081/dashboard.html");
    expect(global.fetch).toHaveBeenCalledWith(
      "http://metadata-service:4000/users/sync",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: "123",
          username: "test",
          email: "john@example.com",
          displayName: "John Doe",
        }),
      })
    );
  });

  test("GET /callback handles fetch error gracefully", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    global.fetch.mockRejectedValueOnce(new Error("fail"));

    const res = await request(app).get("/callback");

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("/login");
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
