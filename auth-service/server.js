const express = require("express");
const { initDb } = require("./auth-db");
const { configureSecurity } = require("./config/security");
const { configureSession } = require("./config/session");
const { configurePassport } = require("./config/passport");
const authRoutes = require("./routes/authRoutes");

const app = express();
const PORT = 3000;

// Configuration de la sécurité (CORS, rate limiting)
configureSecurity(app);

// Configuration de la session
configureSession(app);

// Configuration de Passport
configurePassport(app);

// Routes
app.use("/", authRoutes);

// Initialisation de la base de données et démarrage du serveur
initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Auth Service lancé sur http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Erreur lors de l'initialisation de la DB:", err);
    process.exit(1);
  });

module.exports = app;
