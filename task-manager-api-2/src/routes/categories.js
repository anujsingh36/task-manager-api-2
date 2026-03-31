const express = require('express');
const router = express.Router();
const {
  createCategory,
  getAllCategories,
  updateCategory,
  deleteCategory,
} = require('../controllers/categoryController');
const { authenticate } = require('../middleware/auth');
const { validateCategory } = require('../validators');

router.use(authenticate);

router.route('/')
  .post(validateCategory, createCategory)
  .get(getAllCategories);

router.route('/:id')
  .patch(validateCategory, updateCategory)
  .delete(deleteCategory);

module.exports = router;
