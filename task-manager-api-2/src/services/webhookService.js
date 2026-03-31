const axios = require('axios');

// send a POST to the configured webhook URL
// retries up to 3 times with exponential backoff if it fails
const sendWebhook = async (payload, attempt = 1) => {
  const webhookUrl = process.env.WEBHOOK_URL;

  if (!webhookUrl) {
    console.log('[WEBHOOK] WEBHOOK_URL not set, skipping');
    return;
  }

  try {
    const response = await axios.post(webhookUrl, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 5000,
    });

    console.log(`[WEBHOOK] sent successfully (attempt ${attempt}), status: ${response.status}`);
    console.log('[WEBHOOK] payload:', JSON.stringify(payload, null, 2));
  } catch (err) {
    const maxRetries = 3;

    if (attempt < maxRetries) {
      // exponential backoff: 2s, 4s, 8s
      const delay = Math.pow(2, attempt) * 1000;
      console.log(`[WEBHOOK] attempt ${attempt} failed (${err.message}), retrying in ${delay / 1000}s...`);

      await new Promise((resolve) => setTimeout(resolve, delay));
      return sendWebhook(payload, attempt + 1);
    } else {
      console.error(`[WEBHOOK] all ${maxRetries} attempts failed for payload:`, payload);
      console.error('[WEBHOOK] last error:', err.message);
    }
  }
};

// called when a task is marked as completed
const notifyTaskCompleted = (task) => {
  const payload = {
    event: 'task.completed',
    taskId: task._id.toString(),
    title: task.title,
    userId: task.userId,
    completedAt: new Date().toISOString(),
    dueDate: task.dueDate,
  };

  // fire and forget - don't await this so it doesn't slow down the response
  sendWebhook(payload);
};

module.exports = { sendWebhook, notifyTaskCompleted };
