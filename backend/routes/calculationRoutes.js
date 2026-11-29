const router = require('express').Router();
const validateObjectId = require('../middleware/validateObjectId');
const salary = require('../controllers/salaryController');

router
  .route('/:calculationId')
  .all(validateObjectId('calculationId'))
  .get(salary.getCalculation)
  .delete(salary.deleteCalculation);

router
  .route('/:calculationId/payment')
  .all(validateObjectId('calculationId'))
  .post(salary.markPaid)
  .delete(salary.undoPayment);

module.exports = router;
