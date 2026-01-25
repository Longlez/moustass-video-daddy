const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "root",
  database: process.env.DB_NAME || "moustass_db",
  waitForConnections: true,
  connectionLimit: 10,
});

async function initDatabase() {
  const connection = await pool.getConnection();
  try {
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS users (
        user_id VARCHAR(255) PRIMARY KEY,
        username VARCHAR(255),
        email VARCHAR(255),
        display_name VARCHAR(255)
      )
    `);

    await connection.execute(`
      CREATE TABLE IF NOT EXISTS user_keys (
        key_id VARCHAR(255) PRIMARY KEY,
        user_id VARCHAR(255),
        type VARCHAR(50),
        size INT,
        public_pem TEXT,
        statut VARCHAR(50),
        FOREIGN KEY (user_id) REFERENCES users(user_id)
      )
    `);
  } finally {
    connection.release();
  }
}

module.exports = { pool, initDatabase };
