const express = require('express');
const router = express.Router();
const {
  createTask,
  getAllTasks,
  getTask,
  updateTask,
  deleteTask,
} = require('../controllers/taskController');
const { authenticate } = require('../middleware/auth');
const { validateCreateTask, validateUpdateTask } = require('../validators');

// All task routes require authentication
router.use(authenticate);

router.route('/')
  .post(validateCreateTask, createTask)
  .get(getAllTasks);

router.route('/:id')
  .get(getTask)
  .patch(validateUpdateTask, updateTask)
  .delete(deleteTask);

module.exports = router;
