const { logAudit } = require("../auth-db");

/**
 * Normalise les données utilisateur provenant de Keycloak
 */
function normalizeUserProfile(user) {
  return {
    sub: user.sub || user.id,
    username: user.username || user.preferred_username,
    displayName: user.displayName || user.name || user.preferred_username,
    email: user.email || user.emails?.[0]?.value,
    raw: user,
  };
}

/**
 * Enregistre un événement de connexion réussie
 */
async function logSuccessfulLogin(user, ip) {
  try {
    const actor = user.sub || user.id || "unknown";
    await logAudit({
      actor,
      action: "login_success",
      target: "auth_session",
      ip,
    });
  } catch (err) {
    console.error("Erreur lors de l'enregistrement de l'audit:", err);
    // Ne pas bloquer la connexion si l'audit échoue
  }
}

/**
 * Vérifie si l'utilisateur est authentifié
 */
function isAuthenticated(req) {
  return req.isAuthenticated();
}

module.exports = {
  normalizeUserProfile,
  logSuccessfulLogin,
  isAuthenticated,
};
