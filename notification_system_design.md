# Notification System Design

## Stage 1

### REST API Design

Main actions the API needs to support:
- get all notifications for a student (with pagination)
- get unread only
- mark one or all as read
- get priority inbox (top N)
- real-time push via SSE

**GET /api/v1/notifications**
- Auth header required
- Query params: `?limit=20&page=1&notification_type=Placement&is_read=false`
- Returns paginated list with total count

```json
{
  "notifications": [
    {
      "id": "uuid",
      "type": "Placement",
      "message": "Google hiring drive on 25th May",
      "isRead": false,
      "createdAt": "2026-04-22T17:51:30Z"
    }
  ],
  "total": 100,
  "page": 1,
  "limit": 20
}
```

**PATCH /api/v1/notifications/:id/read** - marks one as read, returns `{ "success": true }`

**PATCH /api/v1/notifications/read-all** - marks all read for a student, returns `{ "updated": 45 }`

**GET /api/v1/notifications/priority?n=10** - top N by priority (Placement > Result > Event, then recency)

For real-time delivery I'd use SSE (Server-Sent Events) since its one-way server→client which is all we need for notifications. Endpoint would be `GET /api/v1/notifications/stream` where client subscribes and server pushes new events. Fallback to polling every 30s if SSE isnt supported.

---

## Stage 2

### DB Design

Going with PostgreSQL here because:
- ACID compliance matters for tracking notification delivery
- has native ENUM types which is perfect for notification types
- good composite index support
- can do JSON columns if we need flexible payloads later

```sql
CREATE TABLE students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  roll_no VARCHAR(100) UNIQUE NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE notification_type AS ENUM ('Event', 'Result', 'Placement');

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  type notification_type NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_notifications_student_unread
  ON notifications(student_id, is_read, created_at DESC);

CREATE INDEX idx_notifications_type ON notifications(type);
```

Scaling wise - 50k students with 100 notifs each = 5M rows, which will get slow. Solutions:
1. Partition the table by created_at (monthly)
2. Archive read notifications older than 90 days to cold storage
3. Redis cache for unread counts so we dont hit the DB every page load

---

## Stage 3

### Query Analysis

Original query has problems:
```sql
SELECT * FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

Issues:
1. `SELECT *` pulls everything - wasteful when we only need a few columns
2. No index on (studentID, isRead) = full table scan on millions of rows
3. ORDER BY without index support is slow
4. No LIMIT means it could return thousands of rows

Fixed:
```sql
SELECT id, type, message, created_at
FROM notifications
WHERE student_id = $1 AND is_read = false
ORDER BY created_at DESC
LIMIT 50;
```

Add this index:
```sql
CREATE INDEX idx_student_unread_date
ON notifications(student_id, is_read, created_at DESC);
```

Regarding the suggestion to "index every column" - thats bad advice. Indexes speed up reads but every INSERT and UPDATE gets slower because each index needs updating. With 50k students getting frequent notifications, too many indexes would kill write performance. Only index columns actually used in WHERE, ORDER BY, and JOIN.

For placement notifs in last 7 days:
```sql
SELECT id, student_id, message, created_at
FROM notifications
WHERE notification_type = 'Placement'
  AND created_at >= NOW() - INTERVAL '7 days'
ORDER BY created_at DESC;
```

---

## Stage 4

### Caching Strategy

Problem: DB gets hammered because every page load fetches notifications.

Multi-layer approach:

**Redis Cache** - cache unread count per student (`unread:studentId`, TTL 60s) and first page of notifs (`notifs:studentId:page1`, TTL 30s). Invalidate on new insert or read-all.

**HTTP Cache Headers** - `Cache-Control: private, max-age=30` on notification responses. Browser wont re-fetch for 30s on tab switches.

**Pagination** - never fetch everything at once. Default 20 per page, lazy load on scroll.

| Strategy | Pro | Con |
|----------|-----|-----|
| Redis | Fast, cuts DB load by 80%+ | Stale data risk, extra infra |
| HTTP Cache | Zero cost | Cant invalidate mid-session |
| Pagination | Always fresh data | More API calls |

Best combo is Redis + Pagination together.

---

## Stage 5

### notify_all Redesign

The original approach loops sequentially through 50k students which is terrible:
- If send_email fails at student 200, the remaining 49.8k never get notified
- No retry mechanism at all
- save_to_db and push_to_app arent atomic with send_email so you can end up with partial state

Better approach - use a message queue:

```
HR clicks "Notify All"
  → API enqueues one job per student into message queue (BullMQ/RabbitMQ)
  → Multiple workers pick jobs in parallel
  → Each worker: save_to_db first, then send_email, then push_to_app
  → If email fails: mark failed in DB, retry up to 3 times with exponential backoff
```

Should save_to_db and send_email be in a transaction? No - email is an external side effect, cant roll it back. Save to DB first so the notification exists in-app even if email delivery fails. Retry email separately.

```javascript
async function notify_all(student_ids, message) {
  for (const student_id of student_ids) {
    await queue.add("send-notification", { student_id, message }, {
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 }
    });
  }
}

// workers run in parallel
queue.process("send-notification", async (job) => {
  const { student_id, message } = job.data;
  await save_to_db(student_id, message);
  await send_email(student_id, message);
  await push_to_app(student_id, message);
});
```

---

## Stage 6

### Priority Inbox

Algorithm: weighted scoring + min-heap

Scoring formula:
```
score = typeWeight + recencyScore

typeWeight: Placement=3000, Result=2000, Event=1000
recencyScore = max(0, 1000 - minutesSinceCreated)
```

This way Placement always outranks Result which always outranks Event, and within same type newer ones come first.

Using a min-heap of size N (10) instead of sorting the whole array because:
- Insert is O(log N) vs O(n log n) for full sort
- When a new notification comes in, compare with heap minimum - if higher score, replace and heapify
- Always have the top N ready with minimal work

This is way more efficient when notifications keep arriving since we dont need to re-sort everything each time.
