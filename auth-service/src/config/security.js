const cors = require('cors');
const rateLimit = require('express-rate-limit');

/**
 * Configure les middlewares de sécurité
 */
function configureSecurity(app) {
  // CORS - Autoriser les requêtes depuis le frontend
  app.use(cors({
    origin: 'http://localhost:8081',
    credentials: true  // Important pour les cookies de session
  }));

  // Rate limiting - Anti-DoS (100 requêtes / 15 minutes)
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // 100 requêtes max par fenêtre
    message: 'Trop de requêtes, veuillez réessayer plus tard.'
  });

  app.use(limiter);
}

module.exports = {
  configureSecurity
};