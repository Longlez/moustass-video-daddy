const express = require("express");
const rateLimit = require("express-rate-limit");
const METADATA_URL = process.env.METADATA_SERVICE_URL;
const passport = require("passport");
const router = express.Router();
const authService = require("../services/authService");
const { requireAuth } = require("../middleware/authMiddleware");

// Rate limiter for login attempts
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 login requests per windowMs
  message: "Too many login attempts from this IP, please try again later.",
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
});

router.get(
  "/login",
  loginLimiter,
  passport.authenticate("openidconnect", { prompt: "login" }),
);

router.get(
  "/callback",
  passport.authenticate("openidconnect", { failureRedirect: "/login" }),
  async (req, res) => {
    try {
      const user = authService.normalizeUserProfile(req.user);
      await fetch(`${METADATA_URL}/users/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: user.sub || user.id,
          username: user.preferred_username || user.username,
          email: user.email,
          displayName: user.name || user.given_name + " " + user.family_name,
        }),
      });
      await authService.logSuccessfulLogin(user, req.ip);
      res.redirect("http://localhost:8081/dashboard.html");
    } catch (err) {
      console.error("Erreur lors du callback OIDC:", err); 
      res.redirect("/login");
    }
  },
);

router.get("/profile", requireAuth, (req, res) => {
  const user = authService.normalizeUserProfile(req.user);
  res.json({ user });
});

router.get("/logout", (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.session.destroy((err) => {
      if (err) return next(err);
      res.clearCookie("connect.sid", { path: "/" });
      res.redirect("http://localhost:8081");
    });
  });
});

module.exports = router;
