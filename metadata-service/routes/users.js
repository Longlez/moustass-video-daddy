const express = require('express');
const crypto = require('crypto');
const { pool } = require('../metadata-db');
const vault = require('node-vault')({
  apiVersion: 'v1',
  endpoint: process.env.VAULT_ADDR,
  token: process.env.VAULT_TOKEN,
});

const router = express.Router();

function generateRSAKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 3072,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
  });
  return { publicKey, privateKey };
}

async function createUserIfNotExists({ user_id, username, email, displayName }) {
  await pool.execute(
    `INSERT IGNORE INTO users (user_id, username, email, display_name)
     VALUES (?, ?, ?, ?)`,
    [user_id, username, email || null, displayName || null]
  );
}

async function createUserKeyInVaultIfNotExists(user_id) {
  // Vérifie si une clé active existe
  const [rows] = await pool.execute(
    'SELECT key_id FROM user_keys WHERE user_id = ? AND statut = ?',
    [user_id, 'active']
  );
  if (rows.length > 0) {
    console.log('🔑 Clé existante pour', user_id);
    return;
  }

  console.log('🆕 Création nouvelle clé pour', user_id);
  const keyId = crypto.randomUUID();
  const { publicKey, privateKey } = generateRSAKeyPair();

  try {
    // Stocker la clé privée dans Vault
    console.log('📝 Écriture dans Vault:', `secret/data/keys/${user_id}`);
    const result = await vault.write(`secret/data/keys/${user_id}`, {
      data: { private_key_pem: privateKey }
    });
    console.log('✅ Vault write result:', result);
  } catch (err) {
    console.error('❌ Erreur Vault write:', err.message);
    if (err.response) {
      console.error('   Status:', err.response.statusCode);
      console.error('   Body:', JSON.stringify(err.response.body));
    }
    throw err;
  }

  // Stocker la clé publique en base
  await pool.execute(
    `INSERT INTO user_keys (key_id, user_id, type, size, public_pem, statut)
     VALUES (?, ?, 'RSA-PSS', 3072, ?, 'active')`,
    [keyId, user_id, publicKey]
  );
  
  console.log('✅ Clé publique stockée en base');
}


// Sync user
router.post('/sync', async (req, res) => {
  try {
    const { user_id, username, email, displayName } = req.body;
    if (!user_id || !username) return res.status(400).json({ error: 'user_id et username requis' });

    await createUserIfNotExists({ user_id, username, email, displayName });
    await createUserKeyInVaultIfNotExists(user_id);

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Get user key
router.get('/user_keys/:userId', async (req, res) => {
  try {
    const userId = req.params.userId;
    const [rows] = await pool.execute(
      'SELECT key_id, type, size, public_pem, statut FROM user_keys WHERE user_id = ?',
      [userId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Clé non trouvée' });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// Get all users except current
router.get('/', async (req, res) => {
  try {
    const currentUserId = req.params.userId;
    const [rows] = await pool.execute(
      'SELECT user_id, username, display_name, email FROM users WHERE user_id != ?',
      [currentUserId || '']
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;