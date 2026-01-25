const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'root',
  database: process.env.DB_NAME || 'moustass_db',
  waitForConnections: true,
  connectionLimit: 10,
});

async function initDatabase() {
  const connection = await pool.getConnection();
  try {
    // users
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS users (
        user_id VARCHAR(255) PRIMARY KEY,
        username VARCHAR(255),
        email VARCHAR(255),
        display_name VARCHAR(255),
        role ENUM('sender','recipient','admin_security') DEFAULT 'sender'
      );
    `);

    // messages
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS messages (
        message_id VARCHAR(255) PRIMARY KEY,
        owner_id VARCHAR(255),
        recipient_id VARCHAR(255),
        media_sha256 VARCHAR(64),
        media_sig_base64 TEXT,
        sig_alg VARCHAR(50),
        signer_kid VARCHAR(255),
        manifest_json TEXT,
        encrypted_aes_key TEXT,
        iv VARCHAR(100),
        auth_tag VARCHAR(100),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME,
        viewed_at DATETIME DEFAULT NULL,
        expires_after_seconds INT DEFAULT 86400,
        FOREIGN KEY (owner_id) REFERENCES users(user_id),
        FOREIGN KEY (recipient_id) REFERENCES users(user_id)
      );
    `);

    // user_keys
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS user_keys (
        key_id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        type VARCHAR(50),
        size INT,
        public_pem TEXT,
        statut VARCHAR(50),
        FOREIGN KEY (user_id) REFERENCES users(user_id)
      );
    `);

    // message_audits
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS message_audits (
        id INT AUTO_INCREMENT PRIMARY KEY,
        message_id VARCHAR(255) NOT NULL,
        actor VARCHAR(255) NOT NULL,
        action VARCHAR(255) NOT NULL,
        owner_id VARCHAR(255) NOT NULL,
        recipient_id VARCHAR(255) NOT NULL,
        media_sha256 VARCHAR(64),
        manifest_json TEXT,
        ip VARCHAR(45),
        read_at DATETIME NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_message_id (message_id),
        INDEX idx_actor (actor),
        INDEX idx_action (action)
      );
    `);

    console.log('✅ Toutes les tables créées ou vérifiées');
  } finally {
    connection.release();
  }
}

// Fonction pour logger un audit de message
async function logMessageAudit(data) {
  const { 
    message_id, 
    actor, 
    action, 
    owner_id, 
    recipient_id, 
    media_sha256, 
    ip, 
    manifest_json,
    read_at 
  } = data;

  await pool.execute(
    `INSERT INTO message_audits 
     (message_id, actor, action, owner_id, recipient_id, media_sha256, manifest_json, ip, read_at) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [message_id, actor, action, owner_id, recipient_id, media_sha256, manifest_json, ip, read_at]
  );

  console.log(`📝 Audit enregistré: ${action} - ${message_id} par ${actor}`);
}

module.exports = { pool, initDatabase, logMessageAudit };