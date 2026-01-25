// __tests__/authService.test.js
const authService = require("../src/services/authService");
const { logAudit } = require("../src/auth-db");

jest.mock("../src/auth-db", () => ({
  logAudit: jest.fn(),
}));

// Mock global console.error pour ne rien afficher pendant les tests
beforeAll(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(() => {
  console.error.mockRestore();
});

describe("authService", () => {
  describe("normalizeUserProfile", () => {
    it("normalise correctement un profil complet", () => {
      const user = { id: "123", username: "john", name: "John Doe", email: "john@example.com" };
      const normalized = authService.normalizeUserProfile(user);
      expect(normalized).toEqual({
        sub: "123",
        username: "john",
        displayName: "John Doe",
        email: "john@example.com",
        raw: user,
      });
    });

    it("gère les valeurs manquantes", () => {
      const user = { sub: "456", preferred_username: "jane" };
      const normalized = authService.normalizeUserProfile(user);
      expect(normalized).toEqual({
        sub: "456",
        username: "jane",
        displayName: "jane",
        email: undefined,
        raw: user,
      });
    });
  });

  describe("logSuccessfulLogin", () => {
    it("appelle logAudit avec les bons paramètres", async () => {
      const user = { sub: "789" };
      const ip = "1.2.3.4";
      await authService.logSuccessfulLogin(user, ip);
      expect(logAudit).toHaveBeenCalledWith({
        actor: "789",
        action: "login_success",
        target: "auth_session",
        ip: "1.2.3.4",
      });
    });

    it("ne échoue pas si logAudit throw", async () => {
      logAudit.mockImplementationOnce(() => { throw new Error("fail"); });
      const user = { sub: "000" };
      const ip = "5.6.7.8";
      await expect(authService.logSuccessfulLogin(user, ip)).resolves.toBeUndefined();
    });
  });

  describe("isAuthenticated", () => {
    it("retourne la valeur de req.isAuthenticated", () => {
      expect(authService.isAuthenticated({ isAuthenticated: () => true })).toBe(true);
      expect(authService.isAuthenticated({ isAuthenticated: () => false })).toBe(false);
    });
  });
});
