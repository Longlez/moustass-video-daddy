const authService = require('../services/authService');

/**
 * Middleware pour vérifier que l'utilisateur est authentifié
 */
function requireAuth(req, res, next) {
  if (!authService.isAuthenticated(req)) {
    return res.status(401).json({ error: 'Non authentifié' });
  }
  next();
}

module.exports = {
  requireAuth
};