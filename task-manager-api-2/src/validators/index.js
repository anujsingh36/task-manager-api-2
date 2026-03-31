const Joi = require('joi');

const registerSchema = Joi.object({
  name: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Name is required',
    'string.min': 'Name must be at least 2 characters',
    'any.required': 'Name is required',
  }),
  email: Joi.string().trim().email().required().messages({
    'string.empty': 'Email is required',
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required',
  }),
  password: Joi.string().min(8).max(128).required().messages({
    'string.empty': 'Password is required',
    'string.min': 'Password must be at least 8 characters',
    'any.required': 'Password is required',
  }),
});

const loginSchema = Joi.object({
  email: Joi.string().trim().email().required().messages({
    'string.empty': 'Email is required',
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required',
  }),
  password: Joi.string().required().messages({
    'string.empty': 'Password is required',
    'any.required': 'Password is required',
  }),
});

const createTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required().messages({
    'string.empty': 'Title is required',
    'any.required': 'Title is required',
  }),
  description: Joi.string().trim().max(2000).allow('').optional(),
  dueDate: Joi.string().isoDate().required().messages({
    'string.isoDate': 'Due date must be a valid ISO 8601 date (e.g. 2025-12-31T10:00:00Z)',
    'any.required': 'Due date is required',
  }),
  status: Joi.string().valid('pending', 'completed').optional(),
  categoryId: Joi.string().optional().allow(null),
  tags: Joi.array().items(Joi.string().trim().max(50)).optional(),
});

const updateTaskSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).optional(),
  description: Joi.string().trim().max(2000).allow('').optional(),
  dueDate: Joi.string().isoDate().optional().messages({
    'string.isoDate': 'Due date must be a valid ISO 8601 date',
  }),
  status: Joi.string().valid('pending', 'completed').optional(),
  categoryId: Joi.string().optional().allow(null),
  tags: Joi.array().items(Joi.string().trim().max(50)).optional(),
}).min(1).messages({
  'object.min': 'At least one field must be provided for update',
});

const categorySchema = Joi.object({
  name: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'Category name is required',
    'any.required': 'Category name is required',
  }),
});

const validate = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true,
  });

  if (error) {
    const errors = error.details.map((d) => d.message);
    return res.status(400).json({
      status: 'error',
      message: 'Validation failed',
      errors,
    });
  }

  req.body = value;
  next();
};

module.exports = {
  validateRegister: validate(registerSchema),
  validateLogin: validate(loginSchema),
  validateCreateTask: validate(createTaskSchema),
  validateUpdateTask: validate(updateTaskSchema),
  validateCategory: validate(categorySchema),
};
