// __tests__/authRoutes.test.js
const request = require("supertest");
const express = require("express");

// Mock authService
const authService = require("../src/services/authService");
jest.mock("../src/services/authService", () => ({
  normalizeUserProfile: jest.fn(u => u),
  logSuccessfulLogin: jest.fn().mockResolvedValue(true),
}));

// Mock global fetch
global.fetch = jest.fn().mockResolvedValue({
  ok: true,
  json: async () => ({}),
});

// Mock Passport et requireAuth
jest.mock("passport", () => ({
  authenticate: (strategy, options) => (req, res, next) => {
    // simule un user pour callback
    if (strategy === "openidconnect" && req.path === "/callback") {
      req.user = { id: "123", username: "test" };
    }
    // login et callback font redirect
    if (req.path === "/login" || req.path === "/callback") {
      return res.redirect("http://localhost:8081/dashboard.html");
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

const authRoutes = require("../src/routes/authRoutes");

describe("Auth Routes minimal", () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());

    // Mock req.logout et req.session.destroy pour /logout
    app.use((req, res, next) => {
      req.logout = jest.fn(cb => cb && cb());
      req.session = { destroy: jest.fn(cb => cb && cb()) };
      next();
    });

    app.use("/", authRoutes);
  });

  test("GET /login returns 302", async () => {
    const res = await request(app).get("/login");
    expect(res.status).toBe(302);
  });

  test("GET /callback returns 302", async () => {
    const res = await request(app).get("/callback");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("http://localhost:8081/dashboard.html");
  });

  test("GET /profile returns user JSON", async () => {
    const res = await request(app).get("/profile");
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: "123", username: "test" });
  });

  test("GET /logout returns 302", async () => {
    const res = await request(app).get("/logout");
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("http://localhost:8081");
  });
});
