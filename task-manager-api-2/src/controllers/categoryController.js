const Category = require('../models/Category');
const Task = require('../models/Task');
const { createError } = require('../middleware/errorHandler');

// POST /api/categories
const createCategory = async (req, res, next) => {
  try {
    const { name } = req.body;

    const existing = await Category.findOne({ name, userId: req.user.id });
    if (existing) {
      return next(createError(400, 'You already have a category with that name'));
    }

    const category = await Category.create({ name, userId: req.user.id });

    res.status(201).json({
      status: 'success',
      message: 'Category created',
      data: { category },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/categories
const getAllCategories = async (req, res, next) => {
  try {
    const categories = await Category.find({ userId: req.user.id }).sort({ name: 1 });

    res.status(200).json({
      status: 'success',
      data: { categories },
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/categories/:id
const updateCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return next(createError(404, 'Category not found'));
    }

    if (category.userId !== req.user.id) {
      return next(createError(403, 'You do not have permission to update this category'));
    }

    const { name } = req.body;

    const duplicate = await Category.findOne({ name, userId: req.user.id });
    if (duplicate && duplicate._id.toString() !== req.params.id) {
      return next(createError(400, 'You already have a category with that name'));
    }

    category.name = name;
    await category.save();

    res.status(200).json({
      status: 'success',
      message: 'Category updated',
      data: { category },
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/categories/:id
const deleteCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);

    if (!category) {
      return next(createError(404, 'Category not found'));
    }

    if (category.userId !== req.user.id) {
      return next(createError(403, 'You do not have permission to delete this category'));
    }

    // remove category reference from any tasks that use it
    await Task.updateMany(
      { categoryId: category._id, userId: req.user.id },
      { $set: { categoryId: null } }
    );

    await category.deleteOne();

    res.status(200).json({
      status: 'success',
      message: 'Category deleted',
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { createCategory, getAllCategories, updateCategory, deleteCategory };
