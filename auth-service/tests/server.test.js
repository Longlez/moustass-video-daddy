// tests/server.test.js
const express = require("express");
const request = require("supertest");

// Mock des modules externes
jest.mock("../src/auth-db", () => ({
  initDb: jest.fn().mockResolvedValue(true),
}));
jest.mock("../src/config/security", () => ({
  configureSecurity: jest.fn((app) => app),
}));
jest.mock("../src/config/session", () => ({
  configureSession: jest.fn((app) => app),
}));
jest.mock("../src/config/passport", () => ({
  configurePassport: jest.fn((app) => app),
}));
jest.mock("../src/routes/authRoutes", () => {
  const express = require("express");
  const router = express.Router();
  router.get("/test", (req, res) => res.json({ ok: true }));
  return router;
});

// Crée l'app Express comme dans ton serveur principal
const { configureSecurity } = require("../src/config/security");
const { configureSession } = require("../src/config/session");
const { configurePassport } = require("../src/config/passport");
const authRoutes = require("../src/routes/authRoutes");

describe("Server minimal", () => {
  let app;

  beforeEach(async () => {
    app = express();
    app.disable('x-powered-by');
    app.use(express.json());
    configureSecurity(app);
    configureSession(app);
    configurePassport(app);
    app.use("/", authRoutes);
  });

  test("GET /test fonctionne", async () => {
    const res = await request(app).get("/test");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});
