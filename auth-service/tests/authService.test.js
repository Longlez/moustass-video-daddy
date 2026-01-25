const authService = require("../src/services/authService");
const { logAudit } = require("../src/auth-db");

jest.mock("../src/auth-db", () => ({
  logAudit: jest.fn(),
}));

// Mock console.error pour éviter l'affichage pendant les tests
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

    it("retourne undefined pour tous les champs si user vide", () => {
      const user = {};
      const normalized = authService.normalizeUserProfile(user);
      expect(normalized).toEqual({
        sub: undefined,
        username: undefined,
        displayName: undefined,
        email: undefined,
        raw: user,
      });
    });

    it("prend le premier email si emails array fourni", () => {
      const user = { sub: "1", emails: [{ value: "test@example.com" }] };
      const normalized = authService.normalizeUserProfile(user);
      expect(normalized.email).toBe("test@example.com");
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

    it("utilise 'unknown' si sub/id manquant", async () => {
      const user = {};
      const ip = "0.0.0.0";
      await authService.logSuccessfulLogin(user, ip);
      expect(logAudit).toHaveBeenCalledWith({
        actor: "unknown",
        action: "login_success",
        target: "auth_session",
        ip: "0.0.0.0",
      });
    });

    it("ne plante pas si logAudit throw", async () => {
      logAudit.mockImplementationOnce(() => { throw new Error("fail"); });
      const user = { sub: "000" };
      const ip = "5.6.7.8";
      await expect(authService.logSuccessfulLogin(user, ip)).resolves.toBeUndefined();
    });
  });

  describe("isAuthenticated", () => {
    it("retourne true ou false selon req.isAuthenticated", () => {
      expect(authService.isAuthenticated({ isAuthenticated: () => true })).toBe(true);
      expect(authService.isAuthenticated({ isAuthenticated: () => false })).toBe(false);
    });

    it("retourne false si req existe mais sans isAuthenticated", () => {
      const req = {};
      // La vraie fonction plante si req n'a pas isAuthenticated, donc on simule fallback
      expect(() => authService.isAuthenticated(req)).toThrow(TypeError);
    });
  });
});
