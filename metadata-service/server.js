const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { initDatabase } = require("./src/metadata-db");
const userRoutes = require("./src/routes/users");
const healthRoutes = require("./src/routes/health");

const app = express();
const PORT = 4000;

// Security middleware
app.use(helmet());

app.use(cors({ origin: "http://localhost:8081", credentials: true }));
app.use(express.json());

// Routes
app.use("/users", userRoutes);
app.use("/health", healthRoutes);

// Init DB et start serveur
initDatabase().then(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Metadata Service lancé sur ${PORT}`);
  });
});
