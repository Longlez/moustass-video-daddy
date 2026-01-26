describe("Config", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  test("throws error if SESSION_SECRET is missing", () => {
    delete process.env.SESSION_SECRET;
    expect(() => require("../src/config/index")).toThrow("SESSION_SECRET environment variable is required");
  });

  test("loads config correctly when SESSION_SECRET is set", () => {
    process.env.SESSION_SECRET = "test-secret";
    process.env.CLIENT_ID = "test-client";
    process.env.DB_HOST = "localhost";
    const config = require("../src/config/index");
    expect(config.SESSION_SECRET).toBe("test-secret");
    expect(config.CLIENT_ID).toBe("test-client");
  });
});