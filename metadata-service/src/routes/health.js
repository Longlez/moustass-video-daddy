const express = require('express');
const router = express.Router();

router.get('/', (_, res) => res.json({ status: 'Metadata Service OK' }));

module.exports = router;
