# Task Manager API (Assignment 3)

This is an extension of my Assignment 2 submission. I added real-time task reminders using BullMQ, task categories and tags, and a webhook that fires when a task is marked as completed.

---

## What's new in this version

- **Task reminders** - when you create a task with a due date, a reminder job gets scheduled. It logs to the console X minutes before the due date (configurable). If you update the due date or mark the task as completed, the old reminder is cancelled and a new one is scheduled if needed.
- **Categories** - users can create their own categories (like "Work", "Personal") and assign them to tasks
- **Tags** - free-form text tags you can add to any task (like "urgent", "client-a")
- **Webhook on completion** - when a task is marked as completed, the app sends a POST request to a webhook URL you configure. It retries up to 3 times with exponential backoff if it fails.

---

## Full tech stack

- Node.js + Express.js
- PostgreSQL (with Sequelize) - user data
- MongoDB (with Mongoose) - tasks and categories
- Redis - needed by BullMQ for the job queue
- BullMQ - for scheduling reminder jobs
- JWT - auth
- bcryptjs - password hashing
- joi - request validation
- axios - for sending webhook requests
- dotenv - environment variables
- Docker + Docker Compose

---

## Folder Structure

```
task-manager-api/
├── src/
│   ├── config/
│   │   ├── postgres.js       # PostgreSQL connection
│   │   ├── mongo.js          # MongoDB connection
│   │   └── redis.js          # Redis config for BullMQ
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── taskController.js # updated - now handles categories, tags, reminders, webhooks
│   │   └── categoryController.js # new
│   ├── jobs/
│   │   └── reminderQueue.js  # BullMQ queue + worker for reminders
│   ├── services/
│   │   └── webhookService.js # sends POST to webhook URL with retry logic
│   ├── middleware/
│   │   ├── auth.js
│   │   └── errorHandler.js
│   ├── models/
│   │   ├── User.js
│   │   ├── Task.js           # updated - added categoryId, tags, reminderJobId
│   │   └── Category.js       # new
│   ├── routes/
│   │   ├── auth.js
│   │   ├── tasks.js
│   │   └── categories.js     # new
│   ├── validators/
│   │   └── index.js          # updated - added category and tag validation
│   ├── utils/
│   │   └── jwt.js
│   ├── app.js
│   └── server.js
├── .env.example
├── docker-compose.yml
├── Dockerfile
└── README.md
```

---

## Design decisions

**Why I let users create their own categories instead of pre-defining them**
Pre-defined categories like "Work" and "Personal" felt too limiting. Different people organize tasks differently, so I let each user create their own. Categories are scoped per user so two users can have a category with the same name without conflict. When a category is deleted, tasks that used it just have their categoryId set to null instead of getting deleted too.

**Why tags are free-form strings on the Task model**
Tags don't need their own collection because they're just labels. Storing them as a string array on the task keeps things simple and makes filtering easy using MongoDB's `$all` operator. I didn't add a separate tags collection because that felt over-engineered for this use case.

**How reminder scheduling works**
I used BullMQ with Redis as the backend. When a task is created or its due date changes, I calculate how many milliseconds until `dueDate - REMINDER_MINUTES_BEFORE` and schedule a delayed job. Each job has a consistent ID (`reminder-{taskId}`) so if the due date changes I can cancel the old job and schedule a new one. If the task is completed or deleted, the reminder is cancelled. If the due date is already less than REMINDER_MINUTES_BEFORE away, we skip the reminder since it's too late.

**Webhook retry logic**
The webhook call is fire-and-forget (not awaited) so it doesn't slow down the API response. The `sendWebhook` function calls itself recursively up to 3 times. Between each retry the delay doubles - 2 seconds, then 4 seconds, then 8 seconds. If all 3 fail it just logs the error.

---

## How to run locally

### Option 1: Docker (recommended - handles Redis too)

```bash
git clone <your-repo-url>
cd task-manager-api

# set your webhook URL first
# open docker-compose.yml and replace the WEBHOOK_URL value

docker compose up --build
```

API will be at http://localhost:3000

To stop:
```bash
docker compose down
```

---

### Option 2: Manual setup

You need Node.js, PostgreSQL, MongoDB, and Redis installed.

```bash
git clone <your-repo-url>
cd task-manager-api
npm install

# create postgres database
psql -U postgres -c "CREATE DATABASE taskmanager;"

# copy env file and fill it in
cp .env.example .env

npm run dev
```

**Installing Redis locally:**
- Mac: `brew install redis && brew services start redis`
- Ubuntu: `sudo apt install redis-server && sudo systemctl start redis`
- Windows: use the Docker option or WSL

---

## Environment Variables

```
PORT=3000
NODE_ENV=development

JWT_SECRET=put_something_long_and_random_here
JWT_EXPIRES_IN=7d

PG_HOST=localhost
PG_PORT=5432
PG_DATABASE=taskmanager
PG_USER=postgres
PG_PASSWORD=yourpassword

MONGO_URI=mongodb://localhost:27017/taskmanager

REDIS_HOST=localhost
REDIS_PORT=6379

# go to webhook.site, copy your unique URL and paste it here
WEBHOOK_URL=https://webhook.site/your-unique-id

# how many minutes before due date to trigger the reminder (default 60)
REMINDER_MINUTES_BEFORE=60
```

---

## API Endpoints

Base URL: `http://localhost:3000/api`

All task and category routes require `Authorization: Bearer <token>`

---

### Auth (same as before)

| Method | Endpoint | Description |
|---|---|---|
| POST | /api/auth/register | register a new user |
| POST | /api/auth/login | login and get token |
| GET | /api/auth/profile | get your profile |

---

### Categories

#### POST /api/categories — create a category

```json
{ "name": "Work" }
```

Response (201):
```json
{
  "status": "success",
  "message": "Category created",
  "data": {
    "category": {
      "_id": "...",
      "name": "Work",
      "userId": "your-user-id",
      "createdAt": "..."
    }
  }
}
```

---

#### GET /api/categories — list your categories

Response (200):
```json
{
  "status": "success",
  "data": {
    "categories": [
      { "_id": "...", "name": "Personal", ... },
      { "_id": "...", "name": "Work", ... }
    ]
  }
}
```

---

#### PATCH /api/categories/:id — rename a category

```json
{ "name": "Work Projects" }
```

---

#### DELETE /api/categories/:id — delete a category

Tasks that used this category will have their categoryId set to null automatically.

---

### Tasks (updated)

#### POST /api/tasks — create a task

New fields: `categoryId` (optional), `tags` (optional array of strings)

```json
{
  "title": "Finish report",
  "description": "Q4 report for the client",
  "dueDate": "2025-12-31T10:00:00Z",
  "status": "pending",
  "categoryId": "mongo-category-id",
  "tags": ["urgent", "client-a"]
}
```

When this is created, a reminder job is automatically scheduled for 60 minutes before the due date (or whatever REMINDER_MINUTES_BEFORE is set to).

Response (201):
```json
{
  "status": "success",
  "message": "Task created successfully",
  "data": {
    "task": {
      "_id": "...",
      "title": "Finish report",
      "status": "pending",
      "categoryId": { "_id": "...", "name": "Work" },
      "tags": ["urgent", "client-a"],
      "reminderJobId": "reminder-abc123",
      "dueDate": "...",
      "userId": "..."
    }
  }
}
```

---

#### GET /api/tasks — get all tasks (with filtering)

New query params:

| Param | Example | Description |
|---|---|---|
| `status` | `?status=pending` | filter by status |
| `categoryId` | `?categoryId=abc123` | filter by category |
| `tags` | `?tags=urgent,client-a` | tasks that have ALL of these tags |
| `page` | `?page=2` | pagination |
| `limit` | `?limit=10` | results per page |

You can combine them: `GET /api/tasks?status=pending&tags=urgent`

---

#### PATCH /api/tasks/:id — update a task

Same as before but now you can also update `categoryId` and `tags`.

If you change the `dueDate`, the old reminder is cancelled and a new one is scheduled.

If you set `status` to `completed`, the reminder is cancelled and a webhook POST is fired to your WEBHOOK_URL with this payload:

```json
{
  "event": "task.completed",
  "taskId": "...",
  "title": "Finish report",
  "userId": "...",
  "completedAt": "2025-06-15T14:30:00.000Z",
  "dueDate": "..."
}
```

If the webhook fails, it retries up to 3 times (waits 2s, then 4s, then 8s between retries).

---

#### GET /api/tasks/:id — get a single task

Same as before, category is now populated with its name.

---

#### DELETE /api/tasks/:id — delete a task

Same as before, also cancels any pending reminder job.

---

### Error responses

Same format as before:
```json
{
  "status": "error",
  "message": "What went wrong"
}
```

| Code | When |
|---|---|
| 400 | bad input, duplicate category name |
| 401 | missing or invalid token |
| 403 | trying to access someone else's data |
| 404 | not found |
| 500 | server error |

---

## Testing the reminder (for the demo video)

To see a reminder fire quickly without waiting an hour, temporarily set `REMINDER_MINUTES_BEFORE=0` in your .env and create a task with a due date a minute or two in the future. The reminder will log to the console almost immediately.
