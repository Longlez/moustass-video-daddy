const passport = require('passport');
const OpenIdConnectStrategy = require('passport-openidconnect').Strategy;
const config = require('./index');

/**
 * Configure Passport avec la stratégie OIDC
 */
function configurePassport(app) {
  // Stratégie OIDC pour Keycloak
  passport.use(new OpenIdConnectStrategy({
    issuer: 'http://localhost:8080/realms/moustass',  // External pour navigateur & validation
    authorizationURL: 'http://localhost:8080/realms/moustass/protocol/openid-connect/auth',  // External pour redirect navigateur
    tokenURL: 'http://keycloak:8080/realms/moustass/protocol/openid-connect/token',  // Interne pour serveur
    userInfoURL: 'http://keycloak:8080/realms/moustass/protocol/openid-connect/userinfo',  // Interne pour serveur
    clientID: config.CLIENT_ID,
    clientSecret: config.CLIENT_SECRET,
    callbackURL: config.REDIRECT_URI,
    scope: ['openid', 'profile', 'email'],
  }, (issuer, profile, cb) => {
    return cb(null, profile);
  }));

  // Sérialisation/désérialisation de l'utilisateur dans la session
  passport.serializeUser((user, done) => done(null, user));
  passport.deserializeUser((user, done) => done(null, user));

  // Initialisation de Passport avec Express
  app.use(passport.initialize());
  app.use(passport.session());
}

module.exports = {
  configurePassport
};