const router = require('express').Router();
const attendance = require('../controllers/attendanceController');

router.route('/').get(attendance.getDay).post(attendance.saveDay);

module.exports = router;
