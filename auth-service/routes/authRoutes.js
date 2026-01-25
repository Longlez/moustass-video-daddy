const express = require('express');
const passport = require('passport');
const router = express.Router();
const authService = require('../services/authService');
const { requireAuth } = require('../middleware/authMiddleware');

/**
 * GET /login
 * Initie le flux d'authentification OIDC
 */
router.get('/login', passport.authenticate('openidconnect', {
  prompt: 'login'  // force la page de login même si session existante
}));

/**
 * GET /callback
 * Callback après authentification Keycloak
 */
router.get('/callback',
  passport.authenticate('openidconnect', { failureRedirect: '/login' }),
  async (req, res) => {
    try {
      const user = authService.normalizeUserProfile(req.user);

      // Appel au Metadata Service pour créer l'utilisateur + clé
      await fetch('http://metadata-service:4000/users/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.sub || user.id,
          username: user.preferred_username || user.username,
          email: user.email,
          displayName: user.name || user.given_name + ' ' + user.family_name
        })
      });

      // Log audit (tu l'as déjà)
      await authService.logSuccessfulLogin(user, req.ip);

      res.redirect('http://localhost:8081/dashboard.html');
    } catch (err) {
      console.error('Erreur lors du sync utilisateur:', err);
      res.redirect('/login');
    }
  }
);

/**
 * GET /profile
 * Retourne les informations de l'utilisateur connecté
 */
router.get('/profile', requireAuth, (req, res) => {
  // Normaliser les données utilisateur
  const user = authService.normalizeUserProfile(req.user);
  
  res.json({
    message: 'Vous êtes connecté !',
    user
  });
});

/**
 * GET /logout
 * Déconnecte l'utilisateur
 */
router.get('/logout', (req, res, next) => {
  req.logout(err => {
    if (err) return next(err);
    req.session.destroy(err => {
      if (err) return next(err);
      console.log('Session détruite'); // test
      res.clearCookie('connect.sid', { path: '/' }); // ajouter path si besoin
      res.redirect('http://localhost:8081');
    });
  });
});



module.exports = router;