const session = require('express-session');

/**
 * Configuration des sessions Express
 */
function configureSession(app) {
  app.use(session({
    secret: process.env.SESSION_SECRET || 'super-secret-change-in-prod',
    resave: false,
    saveUninitialized: false,  // false pour éviter sessions vides
    cookie: {
      secure: process.env.NODE_ENV === 'production', // true en production
      httpOnly: true,
      sameSite: 'lax',         // important pour cross-site
      maxAge: 3600000          // 1 heure
    }
  }));
}

module.exports = {
  configureSession
};