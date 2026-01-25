const crypto = require("crypto");
const { pool } = require("../metadata-db");

function generateRSAKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 3072,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return { publicKey, privateKey };
}

async function createUser(user_id, username, email, displayName) {
  await pool.execute(
    "INSERT IGNORE INTO users (user_id, username, email, display_name) VALUES (?, ?, ?, ?)",
    [user_id, username, email || null, displayName || null]
  );
}

async function createUserKeyPair(user_id) {
  // Vérifier si une clé active existe
  const [rows] = await pool.execute(
    "SELECT key_id FROM user_keys WHERE user_id = ? AND statut = ?",
    [user_id, "active"]
  );
  if (rows.length > 0) {
    console.log("🔑 Clé existante pour", user_id);
    return null;
  }

  console.log("🆕 Création nouvelle paire de clés pour", user_id);
  const keyId = crypto.randomUUID();
  const { publicKey, privateKey } = generateRSAKeyPair();

  // Stocker la clé publique en base
  await pool.execute(
    `INSERT INTO user_keys (key_id, user_id, type, size, public_pem, statut)
     VALUES (?, ?, 'RSA-PSS', 3072, ?, 'active')`,
    [keyId, user_id, publicKey]
  );

  console.log("✅ Clé publique stockée en base");

  return { keyId, privateKey, publicKey };
}

async function getUserPublicKey(userId) {
  const [rows] = await pool.execute(
    "SELECT key_id, type, size, public_pem FROM user_keys WHERE user_id = ? AND statut = ?",
    [userId, "active"]
  );
  return rows[0] || null;
}

module.exports = {
  createUser,
  createUserKeyPair,
  getUserPublicKey,
};
