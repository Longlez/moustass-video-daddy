const express = require('express');
const passport = require('passport');
const OpenIdConnectStrategy = require('passport-openidconnect').Strategy;

jest.mock('passport');
jest.mock('passport-openidconnect', () => ({
  Strategy: jest.fn(),
}));

const config = {
  KEYCLOAK_ISSUER: 'https://issuer.test',
  KEYCLOAK_AUTH_URL: 'https://auth.test',
  KEYCLOAK_TOKEN_URL: 'https://token.test',
  KEYCLOAK_USERINFO_URL: 'https://userinfo.test',
  CLIENT_ID: 'client-id',
  CLIENT_SECRET: 'client-secret',
  REDIRECT_URI: 'http://localhost/callback',
};

// Charge le module avec config mocké
jest.mock('../src/config/index', () => config);

const { configurePassport } = require('../src/config/passport'); // chemin vers ton fichier

describe('configurePassport', () => {
  let app;

  beforeEach(() => {
    app = { use: jest.fn() };
    passport.use.mockClear();
    passport.serializeUser.mockClear();
    passport.deserializeUser.mockClear();
    app.use.mockClear();
    OpenIdConnectStrategy.mockClear();
  });

  test('configure la stratégie OpenID Connect', () => {
    configurePassport(app);

    expect(OpenIdConnectStrategy).toHaveBeenCalledWith(
      expect.objectContaining({
        issuer: config.KEYCLOAK_ISSUER,
        authorizationURL: config.KEYCLOAK_AUTH_URL,
        tokenURL: config.KEYCLOAK_TOKEN_URL,
        userInfoURL: config.KEYCLOAK_USERINFO_URL,
        clientID: config.CLIENT_ID,
        clientSecret: config.CLIENT_SECRET,
        callbackURL: config.REDIRECT_URI,
        scope: ['openid', 'profile', 'email'],
      }),
      expect.any(Function) // le callback
    );

    expect(passport.use).toHaveBeenCalledTimes(1);
    expect(passport.serializeUser).toHaveBeenCalledTimes(1);
    expect(passport.deserializeUser).toHaveBeenCalledTimes(1);

    expect(app.use).toHaveBeenCalledWith(passport.initialize());
    expect(app.use).toHaveBeenCalledWith(passport.session());
  });
});
