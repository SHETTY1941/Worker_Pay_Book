const router = require('express').Router();
const { exportExcel } = require('../controllers/exportController');
const { limitConcurrency } = require('../middleware/overload');

// The heaviest request: at most 2 exports at a time on the server, and one per account.
router.get('/excel', limitConcurrency(2), exportExcel);

module.exports = router;
