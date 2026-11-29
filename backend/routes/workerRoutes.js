const router = require('express').Router();
const validateObjectId = require('../middleware/validateObjectId');
const workers = require('../controllers/workerController');
const entries = require('../controllers/entryController');
const salary = require('../controllers/salaryController');

router.route('/').get(workers.listWorkers).post(workers.createWorker);

router
  .route('/:id')
  .all(validateObjectId('id'))
  .get(workers.getWorker)
  .put(workers.updateWorker)
  .delete(workers.deleteWorker);

router.post('/:id/archive', validateObjectId('id'), workers.archiveWorker);
router.post('/:id/restore', validateObjectId('id'), workers.restoreWorker);

router
  .route('/:workerId/entries')
  .all(validateObjectId('workerId'))
  .get(entries.listEntries)
  .post(entries.createEntries);

router.post('/:workerId/calculate', validateObjectId('workerId'), salary.calculate);

router
  .route('/:workerId/calculations')
  .all(validateObjectId('workerId'))
  .get(salary.listCalculations)
  .post(salary.saveCalculation);

module.exports = router;
