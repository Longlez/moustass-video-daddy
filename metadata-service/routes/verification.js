const nodeCrypto = require('crypto');
const { pool } = require('../metadata-db');

/**
 * Vérifie la signature RSA-PSS d'un message
 * @param {string} manifest - Le manifest JSON en string
 * @param {string} signature - La signature en base64
 * @param {string} publicKeyPem - La clé publique PEM
 * @returns {boolean} - true si la signature est valide, false sinon
 */
function verifySignature(manifest, signature, publicKeyPem) {
  try {
    const verify = nodeCrypto.createVerify('RSA-SHA256');
    verify.update(manifest);
    verify.end();
    
    return verify.verify({
      key: publicKeyPem,
      padding: nodeCrypto.constants.RSA_PKCS1_PSS_PADDING,
      saltLength: nodeCrypto.constants.RSA_PSS_SALTLEN_DIGEST
    }, Buffer.from(signature, 'base64'));
  } catch (err) {
    console.error('Erreur vérification signature:', err);
    return false;
  }
}

/**
 * Vérifie l'authenticité complète d'un message
 * @param {string} messageId - ID du message
 * @param {string} userId - ID de l'utilisateur qui vérifie
 * @returns {Promise<object>} - { isValid: boolean, message: string }
 */
async function verifyMessageAuthenticity(messageId, userId) {
  try {
    // 1. Récupérer le message
    const [messages] = await pool.execute(`
      SELECT m.manifest_json, m.media_sig_base64, m.owner_id, m.recipient_id
      FROM messages m
      WHERE m.message_id = ?
    `, [messageId]);

    if (!messages.length) {
      return { isValid: false, message: 'Message non trouvé' };
    }

    const message = messages[0];

    // 2. Vérifier que l'utilisateur est le destinataire
    if (message.recipient_id !== userId) {
      return { isValid: false, message: 'Non autorisé à vérifier ce message' };
    }

    // 3. Récupérer la clé publique du propriétaire (expéditeur)
    const [keys] = await pool.execute(`
      SELECT public_pem
      FROM user_keys
      WHERE user_id = ? AND statut = 'active'
    `, [message.owner_id]);

    if (!keys.length) {
      return { isValid: false, message: 'Clé publique de l\'expéditeur introuvable' };
    }

    // 4. Vérifier la signature
    const isValid = verifySignature(
      message.manifest_json,
      message.media_sig_base64,
      keys[0].public_pem
    );

    if (isValid) {
      return {
        isValid: true,
        message: 'Message authentique ! La signature est valide. Ce message provient bien de l\'expéditeur déclaré et n\'a pas été modifié.'
      };
    } else {
      return {
        isValid: false,
        message: 'Message non authentique ! La signature est invalide. Ce message pourrait avoir été modifié ou ne provient pas de l\'expéditeur déclaré.'
      };
    }

  } catch (err) {
    console.error('Erreur lors de la vérification:', err);
    return {
      isValid: false,
      message: 'Erreur lors de la vérification : ' + err.message
    };
  }
}

module.exports = {
  verifySignature,
  verifyMessageAuthenticity
};