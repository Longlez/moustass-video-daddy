const express = require("express");
const { configureSession } = require("../src/config/session");

describe("Session configuration", () => {
  test("throws error if SESSION_SECRET is missing", () => {
    const app = express();
    delete process.env.SESSION_SECRET;
    expect(() => configureSession(app)).toThrow("SESSION_SECRET environment variable is required");
  });

  test("configures session middleware", () => {
    const app = express();
    process.env.SESSION_SECRET = "test-secret";
    expect(() => configureSession(app)).not.toThrow();
  });
});