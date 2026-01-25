const express = require("express");
const { pool, logMessageAudit } = require("../metadata-db");
const router = express.Router();
const multer = require("multer");
const nodeCrypto = require("crypto");
const { verifyMessageAuthenticity } = require("./verification");
const vault = require('node-vault')({
  apiVersion: 'v1',
  endpoint: process.env.VAULT_ADDR,
  token: process.env.VAULT_TOKEN
});
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand
} = require("@aws-sdk/client-s3");

const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: 'us-east-1',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY,
    secretAccessKey: process.env.S3_SECRET_KEY,
  },
  forcePathStyle: true,
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB max
});

async function getUserPrivateKey(userId) {
  const vaultData = await vault.read(`secret/data/keys/${userId}`);
  return vaultData.data.data.private_key_pem;
}

// Signer avec RSA-PSS
function signWithRSA(data, privateKeyPem) {
  const sign = nodeCrypto.createSign("RSA-SHA256");
  sign.update(data);
  sign.end();

  const signature = sign.sign({
    key: privateKeyPem,
    padding: nodeCrypto.constants.RSA_PKCS1_PSS_PADDING,
    saltLength: nodeCrypto.constants.RSA_PSS_SALTLEN_DIGEST,
  });

  return signature.toString("base64");
}

// Chiffrer avec AES-256-GCM
function encryptAES256GCM(buffer) {
  const aesKey = nodeCrypto.randomBytes(32); // 256 bits
  const iv = nodeCrypto.randomBytes(12); // 96 bits pour GCM

  const cipher = nodeCrypto.createCipheriv("aes-256-gcm", aesKey, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return { encrypted, aesKey, iv, authTag };
}

function encryptAESKeyWithRSA(aesKey, publicKeyPem) {
  const encrypted = nodeCrypto.publicEncrypt(
    {
      key: publicKeyPem,
      padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: "sha256",
    },
    aesKey
  );
  return encrypted.toString("base64");
}

// 🎬 UPLOAD VIDEO
router.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const { owner_id, recipient_id } = req.body;
    const file = req.file;

    if (!file) return res.status(400).json({ error: "Aucun fichier fourni" });
    if (!owner_id || !recipient_id)
      return res.status(400).json({ error: "owner_id et recipient_id requis" });
    if (owner_id !== req.user.sub)
      return res.status(403).json({ error: "Owner invalide" });

    // Hash du fichier
    const hash = nodeCrypto.createHash("sha256");
    hash.update(file.buffer);
    const media_sha256 = hash.digest("hex");

    // Chiffrement AES
    const { encrypted, aesKey, iv, authTag } = encryptAES256GCM(file.buffer);

    // Clé publique du destinataire
    const recipientPublicKey = await getUserPublicKey(recipient_id);
    const encryptedAESKey = encryptAESKeyWithRSA(aesKey, recipientPublicKey);

    const message_id = nodeCrypto.randomUUID();

    // Création du manifest
    const manifest = {
      message_id,
      owner_id,
      recipient_id,
      sha256: media_sha256,
      size: file.size,
      mime_type: file.mimetype,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };

    // Conversion expires_at au format MySQL DATETIME
    const expiresAt = manifest.expires_at.slice(0, 19).replace("T", " ");

    // Signature du manifest
    const ownerPrivateKey = await getUserPrivateKey(owner_id);
    const signature = signWithRSA(JSON.stringify(manifest), ownerPrivateKey);

    // Upload dans S3
    await s3.send(new PutObjectCommand({
      Bucket: "videos",
      Key: `${message_id}.enc`,
      Body: encrypted,
      ContentType: "application/octet-stream",
    }));

    // Insertion dans la DB
    await pool.execute(
      `INSERT INTO messages (
        message_id, owner_id, recipient_id, media_sha256,
        media_sig_base64, sig_alg, signer_kid, manifest_json,
        created_at, expires_at, encrypted_aes_key, iv, auth_tag,
        viewed_at, expires_after_seconds
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?)`,
      [
        message_id, owner_id, recipient_id, media_sha256,
        signature, "RSA-PSS-SHA256", owner_id, JSON.stringify(manifest),
        expiresAt, // <-- corrigé
        encryptedAESKey, iv.toString("base64"), authTag.toString("base64"),
        null, 86400
      ]
    );

    // 🔹 Audit: Message envoyé
    await logMessageAudit({
      message_id,
      actor: owner_id,
      action: "MESSAGE_SENT",
      owner_id,
      recipient_id,
      media_sha256,
      manifest_json: JSON.stringify(manifest),
      ip: req.ip,
      read_at: new Date()
    });

    res.status(201).json({ success: true, message_id, sha256: media_sha256, size: file.size });

  } catch (err) {
    console.error("❌ Erreur upload:", err);
    res.status(500).json({ error: "Erreur serveur", details: err.message });
  }
});



// Récupérer la clé publique du destinataire
async function getUserPublicKey(userId) {
  const [rows] = await pool.execute(
    "SELECT public_pem FROM user_keys WHERE user_id = ? AND statut = ?",
    [userId, "active"]
  );
  if (!rows.length) throw new Error("Clé publique non trouvée");
  return rows[0].public_pem;
}

//message envoyé
router.get("/envoyes", async (req, res) => {
  const userId = req.user.sub;
  const [rows] = await pool.execute(
    `
    SELECT 
      m.message_id,
      m.owner_id,
      o.username AS owner_name,
      m.recipient_id,
      r.username AS recipient_name,
      m.created_at,
      m.expires_at,
      m.sig_alg,
      m.signer_kid
    FROM messages m
    JOIN users o ON m.owner_id = o.user_id
    JOIN users r ON m.recipient_id = r.user_id
    WHERE m.owner_id = ? AND m.recipient_id != ?
    ORDER BY m.created_at DESC
  `,
    [userId, userId]
  );

  res.json(rows);
});

// messages reçus filtrés automatiquement pour ignorer les expirés
router.get("/recue", async (req, res) => {
  const userId = req.user.sub;

  const [rows] = await pool.execute(
    `
    SELECT 
      m.message_id,
      m.owner_id,
      o.username AS owner_name,
      m.recipient_id,
      r.username AS recipient_name,
      m.created_at,
      m.expires_at,
      m.sig_alg,
      m.signer_kid
    FROM messages m
    JOIN users o ON m.owner_id = o.user_id
    JOIN users r ON m.recipient_id = r.user_id
    WHERE m.owner_id != ? 
      AND m.recipient_id = ? 
      AND (m.expires_at IS NULL OR m.expires_at > NOW())
    ORDER BY m.created_at DESC
  `,
    [userId, userId]
  );

  res.json(rows);
});


// Create manifest
router.post("/manifests", async (req, res) => {
  const { manifest, signature, sig_alg, signer_kid } = req.body;
  if (!manifest || !signature || !sig_alg || !signer_kid)
    return res.status(400).json({ error: "Manifeste incomplet" });
  if (manifest.owner_id !== req.user.sub)
    return res.status(403).json({ error: "Owner invalide" });

  await pool.execute(
    `
    INSERT INTO messages (message_id, owner_id, recipient_id, media_sha256, media_sig_base64, sig_alg, signer_kid, manifest_json, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)
  `,
    [
      manifest.message_id,
      manifest.owner_id,
      manifest.recipient_id,
      manifest.sha256,
      signature,
      sig_alg,
      signer_kid,
      JSON.stringify(manifest),
      manifest.expires_at || null,
    ]
  );

  res.status(201).json({ success: true });
});

router.get("/verify/:messageId", async (req, res) => {
  try {
    const messageId = req.params.messageId;
    const userId = req.user.sub;

    const result = await verifyMessageAuthenticity(messageId, userId);

    res.json(result);
  } catch (err) {
    console.error("❌ Erreur vérification:", err);
    res.status(500).json({
      isValid: false,
      message: "Erreur serveur lors de la vérification",
    });
  }
});

// Route pour récupérer une vidéo chiffrée
router.get("/video/:messageId", async (req, res) => {
  try {
    const messageId = req.params.messageId;
    const userId = req.user.sub;

    // 1. Récupérer le message et vérifier les permissions
    const [messages] = await pool.execute(
      `
      SELECT m.*, u.username as owner_name
      FROM messages m
      JOIN users u ON m.owner_id = u.user_id
      WHERE m.message_id = ? AND (m.owner_id = ? OR m.recipient_id = ?)
    `,
      [messageId, userId, userId]
    );

    if (!messages.length) {
      return res
        .status(404)
        .json({ error: "Message non trouvé ou accès refusé" });
    }

    const message = messages[0];
    // const encryptedData = await fs.readFile(encryptedFilePath);
    const obj = await s3.send(
      new GetObjectCommand({
        Bucket: "videos",
        Key: `${messageId}.enc`,
      })
    );

    const encryptedData = Buffer.from(await obj.Body.transformToByteArray());

    // 3. Parser le manifest pour récupérer les infos de chiffrement
    const manifest = JSON.parse(message.manifest_json);

    // 4. Retourner les données nécessaires pour le déchiffrement
    res.json({
      message_id: messageId,
      encrypted_data: encryptedData.toString("base64"),
      manifest: manifest,
      owner_name: message.owner_name,
      created_at: message.created_at,
      encrypted_aes_key: message.encrypted_aes_key,
      iv: message.iv,
      auth_tag: message.auth_tag,
    });
  } catch (err) {
    console.error("❌ Erreur récupération vidéo:", err);
    res.status(500).json({ error: "Erreur serveur", details: err.message });
  }
});

router.get("/video/:messageId/decrypt", async (req, res) => {
  try {
    const messageId = req.params.messageId;
    const userId = req.user.sub;

    const [messages] = await pool.execute(
      `SELECT m.*, u.username as owner_name
       FROM messages m
       JOIN users u ON m.owner_id = u.user_id
       WHERE m.message_id = ? AND (m.owner_id = ? OR m.recipient_id = ?)`,
      [messageId, userId, userId]
    );

    if (!messages.length) return res.status(404).json({ error: "Message non trouvé ou accès refusé" });
    const message = messages[0];

    if (message.recipient_id !== userId)
      return res.status(403).json({ error: "Seul le destinataire peut déchiffrer cette vidéo." });

    const now = new Date();

    // 🔹 Vérifier expiration
    if (message.expires_at && new Date(message.expires_at) <= now) {
      // 🔹 Audit: Message expiré
      await logMessageAudit({
        message_id: messageId,
        actor: userId,
        action: "MESSAGE_EXPIRED",
        owner_id: message.owner_id,
        recipient_id: message.recipient_id,
        media_sha256: message.media_sha256,
        manifest_json: message.manifest_json,
        ip: req.ip,
        read_at: now
      });

      await pool.execute("DELETE FROM messages WHERE message_id = ?", [messageId]);
      return res.status(410).json({ error: "Message expiré et supprimé" });
    }

    // 🔹 Première lecture → audit MESSAGE_READ
    if (!message.viewed_at) {
      const viewedAt = now;
      const expiresAt = new Date(viewedAt.getTime() + (message.expires_after_seconds || 86400) * 1000);
      await pool.execute(
        "UPDATE messages SET viewed_at = ?, expires_at = ? WHERE message_id = ?",
        [viewedAt, expiresAt, messageId]
      );

      await logMessageAudit({
        message_id: messageId,
        actor: userId,
        action: "MESSAGE_READ",
        owner_id: message.owner_id,
        recipient_id: message.recipient_id,
        media_sha256: message.media_sha256,
        manifest_json: message.manifest_json,
        ip: req.ip,
        read_at: viewedAt
      });
    }

    const obj = await s3.send(new GetObjectCommand({ Bucket: "videos", Key: `${messageId}.enc` }));
    const encryptedData = Buffer.from(await obj.Body.transformToByteArray());

    const privateKeyPem = await getUserPrivateKey(message.recipient_id);
    const aesKey = nodeCrypto.privateDecrypt(
      { key: privateKeyPem, padding: nodeCrypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
      Buffer.from(message.encrypted_aes_key, "base64")
    );

    const decipher = nodeCrypto.createDecipheriv("aes-256-gcm", aesKey, Buffer.from(message.iv, "base64"));
    decipher.setAuthTag(Buffer.from(message.auth_tag, "base64"));

    const decrypted = Buffer.concat([decipher.update(encryptedData), decipher.final()]);

    const manifest = JSON.parse(message.manifest_json);
    res.setHeader("Content-Type", manifest.mime_type);
    res.setHeader("Content-Length", decrypted.length);
    res.send(decrypted);

  } catch (err) {
    console.error("❌ Erreur déchiffrement:", err);
    res.status(500).json({ error: "Erreur serveur", details: err.message });
  }
});


module.exports = router;
