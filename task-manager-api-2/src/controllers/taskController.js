const Task = require('../models/Task');
const Category = require('../models/Category');
const { createError } = require('../middleware/errorHandler');
const { scheduleReminder, cancelReminder } = require('../jobs/reminderQueue');
const { notifyTaskCompleted } = require('../services/webhookService');

// POST /api/tasks
const createTask = async (req, res, next) => {
  try {
    const { title, description, dueDate, status, categoryId, tags } = req.body;

    // if categoryId given, make sure it belongs to this user
    if (categoryId) {
      const category = await Category.findById(categoryId);
      if (!category || category.userId !== req.user.id) {
        return next(createError(400, 'Invalid category'));
      }
    }

    const task = await Task.create({
      title,
      description: description || '',
      dueDate: new Date(dueDate),
      status: status || 'pending',
      userId: req.user.id,
      categoryId: categoryId || null,
      tags: tags || [],
    });

    // schedule a reminder for the due date
    const jobId = await scheduleReminder(task);
    if (jobId) {
      task.reminderJobId = jobId;
      await task.save();
    }

    res.status(201).json({
      status: 'success',
      message: 'Task created successfully',
      data: { task },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/tasks
const getAllTasks = async (req, res, next) => {
  try {
    const { status, categoryId, tags, page = 1, limit = 20 } = req.query;

    const filter = { userId: req.user.id };

    if (status) {
      if (!['pending', 'completed'].includes(status)) {
        return next(createError(400, 'Status must be pending or completed'));
      }
      filter.status = status;
    }

    if (categoryId) {
      filter.categoryId = categoryId;
    }

    // filter by tags - match tasks that have ALL of the given tags
    if (tags) {
      const tagList = tags.split(',').map((t) => t.trim()).filter(Boolean);
      if (tagList.length > 0) {
        filter.tags = { $all: tagList };
      }
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .populate('categoryId', 'name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      Task.countDocuments(filter),
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        tasks,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(total / parseInt(limit)),
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/tasks/:id
const getTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id).populate('categoryId', 'name');

    if (!task) {
      return next(createError(404, 'Task not found'));
    }

    if (task.userId !== req.user.id) {
      return next(createError(403, 'You do not have permission to access this task'));
    }

    res.status(200).json({
      status: 'success',
      data: { task },
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/tasks/:id
const updateTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return next(createError(404, 'Task not found'));
    }

    if (task.userId !== req.user.id) {
      return next(createError(403, 'You do not have permission to modify this task'));
    }

    const { title, description, dueDate, status, categoryId, tags } = req.body;
    const wasCompleted = task.status === 'completed';

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (tags !== undefined) task.tags = tags;

    if (categoryId !== undefined) {
      if (categoryId === null) {
        task.categoryId = null;
      } else {
        const category = await Category.findById(categoryId);
        if (!category || category.userId !== req.user.id) {
          return next(createError(400, 'Invalid category'));
        }
        task.categoryId = categoryId;
      }
    }

    // if due date changed, cancel old reminder and schedule a new one
    if (dueDate !== undefined) {
      const newDueDate = new Date(dueDate);
      const dueDateChanged = task.dueDate.getTime() !== newDueDate.getTime();

      if (dueDateChanged) {
        await cancelReminder(task._id.toString());
        task.dueDate = newDueDate;

        const newStatus = status !== undefined ? status : task.status;
        if (newStatus !== 'completed') {
          const jobId = await scheduleReminder(task);
          task.reminderJobId = jobId || null;
        }
      }
    }

    // handle status change
    if (status !== undefined) {
      const beingCompleted = status === 'completed' && task.status !== 'completed';

      if (beingCompleted) {
        // cancel reminder since task is done
        await cancelReminder(task._id.toString());
        task.reminderJobId = null;

        // fire webhook
        notifyTaskCompleted(task);
      }

      // if going back from completed to pending, reschedule reminder
      if (status === 'pending' && wasCompleted) {
        const jobId = await scheduleReminder(task);
        task.reminderJobId = jobId || null;
      }

      task.status = status;
    }

    await task.save();

    res.status(200).json({
      status: 'success',
      message: 'Task updated successfully',
      data: { task },
    });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/tasks/:id
const deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findById(req.params.id);

    if (!task) {
      return next(createError(404, 'Task not found'));
    }

    if (task.userId !== req.user.id) {
      return next(createError(403, 'You do not have permission to delete this task'));
    }

    // cancel any pending reminder before deleting
    await cancelReminder(task._id.toString());

    await task.deleteOne();

    res.status(200).json({
      status: 'success',
      message: 'Task deleted successfully',
    });
  } catch (err) {
    next(err);
  }
};

module.exports = { createTask, getAllTasks, getTask, updateTask, deleteTask };
