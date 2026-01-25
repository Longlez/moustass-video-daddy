// __tests__/authMiddleware.test.js
const express = require("express");
const request = require("supertest");

// Mock du service
const authService = require("../src/services/authService");
jest.mock("../src/services/authService", () => ({
  isAuthenticated: jest.fn(),
}));

const { requireAuth } = require("../src/middleware/authMiddleware");

describe("Middleware requireAuth", () => {
  let app;

  beforeEach(() => {
    app = express();
    app.disable('x-powered-by');
    app.use(express.json());

    // Route test pour utiliser le middleware
    app.get("/protected", requireAuth, (req, res) => {
      res.json({ success: true });
    });
  });

  test("renvoie 401 si non authentifié", async () => {
    authService.isAuthenticated.mockReturnValue(false);

    const res = await request(app).get("/protected");
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Non authentifié" });
  });

  test("laisse passer si authentifié", async () => {
    authService.isAuthenticated.mockReturnValue(true);

    const res = await request(app).get("/protected");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
  });
});
