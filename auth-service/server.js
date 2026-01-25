const express = require("express");
const helmet = require("helmet");
const { initDb } = require("./src/auth-db");
const { configureSecurity } = require("./src/config/security");
const { configureSession } = require("./src/config/session");
const { configurePassport } = require("./src/config/passport");
const authRoutes = require("./src/routes/authRoutes");

const app = express();
const PORT = 3000;

// Security middleware
app.use(helmet());

configureSecurity(app);
configureSession(app);
configurePassport(app);

app.use("/", authRoutes);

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
