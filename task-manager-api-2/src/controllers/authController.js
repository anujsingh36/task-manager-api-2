const User = require('../models/User');
const { generateToken } = require('../utils/jwt');
const { createError } = require('../middleware/errorHandler');

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ where: { email } });
    if (existing) {
      return next(createError(400, 'A user with this email already exists.'));
    }

    const user = await User.create({ name, email, password });

    const token = generateToken({ id: user.id, email: user.email });

    res.status(201).json({
      status: 'success',
      message: 'User registered successfully',
      data: {
        user: user.toSafeObject(),
        token,
      },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ where: { email } });
    if (!user) {
      return next(createError(401, 'Invalid email or password.'));
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return next(createError(401, 'Invalid email or password.'));
    }

    const token = generateToken({ id: user.id, email: user.email });

    res.status(200).json({
      status: 'success',
      message: 'Logged in successfully',
      data: {
        user: user.toSafeObject(),
        token,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/auth/profile  (authenticated)
const getProfile = async (req, res) => {
  res.status(200).json({
    status: 'success',
    data: { user: req.user.toSafeObject() },
  });
};

module.exports = { register, login, getProfile };
