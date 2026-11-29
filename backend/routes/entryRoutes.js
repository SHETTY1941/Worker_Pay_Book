const router = require('express').Router();
const validateObjectId = require('../middleware/validateObjectId');
const entries = require('../controllers/entryController');

router
  .route('/:entryId')
  .all(validateObjectId('entryId'))
  .put(entries.updateEntry)
  .delete(entries.deleteEntry);

module.exports = router;
