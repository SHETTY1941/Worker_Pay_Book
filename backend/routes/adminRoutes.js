const router = require('express').Router();
const validateObjectId = require('../middleware/validateObjectId');
const admin = require('../controllers/adminController');

router.route('/contractors').get(admin.listContractors).post(admin.createContractor);
router.post('/contractors/:id/reset-secret', validateObjectId('id'), admin.resetSecret);
router.post('/contractors/:id/:action(approve|reject|suspend|reactivate)', validateObjectId('id'), admin.changeStatus);
router.delete('/contractors/:id', validateObjectId('id'), admin.deleteContractor);
router.route('/settings').get(admin.getSettings).put(admin.updateSettings);
router.post('/assign-old-data', admin.assignOldData);

module.exports = router;
