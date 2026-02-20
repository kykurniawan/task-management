const express = require('express');

const taskRoutes = require('./tasks');
const router = express.Router();

router.use('/v1', taskRoutes);

module.exports = router;
