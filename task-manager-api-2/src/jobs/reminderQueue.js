const { Queue, Worker } = require('bullmq');
const { redisConnection } = require('../config/redis');
const axios = require('axios');

const QUEUE_NAME = 'task-reminders';

// the queue - we add jobs to this
const reminderQueue = new Queue(QUEUE_NAME, { connection: redisConnection });

// process reminder jobs
const startReminderWorker = () => {
  const worker = new Worker(
    QUEUE_NAME,
    async (job) => {
      const { taskId, taskTitle, userId, dueDate } = job.data;

      console.log('-----------------------------------');
      console.log('[REMINDER] Task due soon!');
      console.log(`  Task ID   : ${taskId}`);
      console.log(`  Title     : ${taskTitle}`);
      console.log(`  User ID   : ${userId}`);
      console.log(`  Due at    : ${new Date(dueDate).toLocaleString()}`);
      console.log(`  Triggered : ${new Date().toLocaleString()}`);
      console.log('-----------------------------------');
    },
    { connection: redisConnection }
  );

  worker.on('completed', (job) => {
    console.log(`[REMINDER] job ${job.id} finished`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[REMINDER] job ${job?.id} failed: ${err.message}`);
  });

  return worker;
};

// schedule a reminder job for a task
// delay is calculated from now until (dueDate - REMINDER_MINUTES_BEFORE)
const scheduleReminder = async (task) => {
  const minutesBefore = parseInt(process.env.REMINDER_MINUTES_BEFORE) || 60;
  const dueDate = new Date(task.dueDate).getTime();
  const triggerAt = dueDate - minutesBefore * 60 * 1000;
  const delay = triggerAt - Date.now();

  // if the trigger time is already in the past, skip it
  if (delay <= 0) {
    console.log(`[REMINDER] due date too soon for task ${task._id}, skipping reminder`);
    return null;
  }

  const job = await reminderQueue.add(
    'remind',
    {
      taskId: task._id.toString(),
      taskTitle: task.title,
      userId: task.userId,
      dueDate: task.dueDate,
    },
    { delay, jobId: `reminder-${task._id}` }
  );

  console.log(`[REMINDER] scheduled for task "${task.title}" in ${Math.round(delay / 60000)} minutes`);
  return job.id;
};

// cancel a reminder if task is updated or completed
const cancelReminder = async (taskId) => {
  try {
    const job = await reminderQueue.getJob(`reminder-${taskId}`);
    if (job) {
      await job.remove();
      console.log(`[REMINDER] cancelled for task ${taskId}`);
    }
  } catch (err) {
    // job might not exist, that's fine
    console.log(`[REMINDER] nothing to cancel for task ${taskId}`);
  }
};

module.exports = { reminderQueue, startReminderWorker, scheduleReminder, cancelReminder };
