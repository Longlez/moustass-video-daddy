const express = require('express');
const cors = require('cors');
const { initDatabase } = require('./metadata-db');
const userRoutes = require('./routes/users');
const messageRoutes = require('./routes/messages');
const healthRoutes = require('./routes/health');
const { requireAuth } = require('./middlewares/auth');

const app = express();
const PORT = 4000;

app.use(cors({ origin: 'http://localhost:8081', credentials: true }));
app.use(express.json());

// Routes
app.use('/users', userRoutes);
app.use('/messages', requireAuth, messageRoutes);
app.use('/health', healthRoutes);

// Init DB et start serveur
initDatabase().then(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Metadata Service lancé sur ${PORT}`);
  });
});