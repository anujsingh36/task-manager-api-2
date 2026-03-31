require('dotenv').config();
const app = require('./app');
const { connectPostgres } = require('./config/postgres');
const { connectMongo } = require('./config/mongo');
const { startReminderWorker } = require('./jobs/reminderQueue');

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  try {
    await connectPostgres();
    await connectMongo();

    // start the BullMQ worker that processes reminder jobs
    startReminderWorker();
    console.log('✅ Reminder worker started');

    app.listen(PORT, () => {
      console.log(`\n🚀 Server running on port ${PORT}`);
      console.log(`   Environment : ${process.env.NODE_ENV || 'development'}`);
      console.log(`   Health check: http://localhost:${PORT}/health`);
      console.log(`   Auth API    : http://localhost:${PORT}/api/auth`);
      console.log(`   Tasks API   : http://localhost:${PORT}/api/tasks`);
      console.log(`   Categories  : http://localhost:${PORT}/api/categories\n`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err.message);
    process.exit(1);
  }
};

startServer();
