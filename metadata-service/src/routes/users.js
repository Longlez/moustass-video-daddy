const express = require("express");
const router = express.Router();
const userService = require("../services/userService");

router.post("/sync", async (req, res) => {
  try {
    const { user_id, username, email, displayName } = req.body;
    if (!user_id || !username)
      return res.status(400).json({ error: "Données manquantes" });

    await userService.createUser(user_id, username, email, displayName);
    const keyPair = await userService.createUserKeyPair(user_id);

    res.json({
      success: true,
      keyPair: keyPair
        ? { keyId: keyPair.keyId, privateKey: keyPair.privateKey }
        : null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/:userId/public-key", async (req, res) => {
  try {
    const userId = req.params.userId;
    const key = await userService.getUserPublicKey(userId);

    if (!key) return res.status(404).json({ error: "Clé non trouvée" });
    res.json(key);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;