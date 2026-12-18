const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const {
  UserQueries,
  EventQueries,
  AttendanceQueries,
  AnalyticsQueries,
  NotificationQueries
} = require('./db');
const seed = require('./seed');

const PORT = process.env.PORT || 3001;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.csv': 'text/csv; charset=utf-8'
};

/**
 * Helper: parse JSON request body
 */
function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
      if (body.length > 1e6) { // 1MB limit
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('Invalid JSON format'));
      }
    });
    req.on('error', reject);
  });
}

/**
 * Helper: send JSON response
 */
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-user-id, Authorization'
  });
  res.end(JSON.stringify(data));
}

/**
 * Helper: send Error response
 */
function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

/**
 * Helper: escape CSV cell values
 */
function csvEscape(val) {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Request Handler
 */
const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const searchParams = reqUrl.searchParams;
  const method = req.method.toUpperCase();

  // Helper: get current user from header
  async function getCurrentUser() {
    const userIdHeader = req.headers['x-user-id'];
    if (!userIdHeader) return null;
    const userId = parseInt(userIdHeader, 10);
    return UserQueries.getById(userId);
  }

  // Helper: ensure admin role
  async function requireAdmin() {
    const user = await getCurrentUser();
    if (!user || user.role !== 'admin') {
      sendError(res, 403, 'Admin privileges required');
      return null;
    }
    return user;
  }

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, x-user-id, Authorization'
    });
    return res.end();
  }

  // --- API ROUTES ---
  if (pathname.startsWith('/api/')) {
    try {
      // Real Auth: Login
      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await parseRequestBody(req);
        const { identifier, password } = body;
        if (!identifier || !password) {
          return sendError(res, 400, 'Student Roll ID / Email and password are required.');
        }
        const user = UserQueries.authenticate(identifier, password);
        if (!user) {
          return sendError(res, 401, 'Invalid credentials. Please verify your Roll ID / Email and password.');
        }
        return sendJson(res, 200, { success: true, user });
      }

      // Real Auth: Register Student
      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = await parseRequestBody(req);
        if (!body.name || !body.email || !body.roll_number || !body.password) {
          return sendError(res, 400, 'Name, Email, Student/Roll ID, and Password are required.');
        }
        if (UserQueries.getByEmail(body.email)) {
          return sendError(res, 400, 'An account with this email already exists.');
        }
        if (UserQueries.getByRollNumber(body.roll_number)) {
          return sendError(res, 400, 'A student with this Roll ID is already registered.');
        }
        const newUser = UserQueries.create({
          ...body,
          role: 'volunteer'
        });
        return sendJson(res, 201, { success: true, user: newUser });
      }

      // 1. Get current user / all personas for quick switcher & login modal
      if (pathname === '/api/auth/personas' && method === 'GET') {
        const admin = UserQueries.getAll('admin')[0] || null;
        const volunteers = UserQueries.getVolunteers();
        return sendJson(res, 200, { admin, volunteers });
      }

      // 2. Admin Analytics
      if (pathname === '/api/analytics/admin' && method === 'GET') {
        const stats = AnalyticsQueries.getAdminStats();
        return sendJson(res, 200, stats);
      }

      // 3. Volunteer Personal Analytics
      const volunteerStatsMatch = pathname.match(/^\/api\/analytics\/volunteer\/(\d+)$/);
      if (volunteerStatsMatch && method === 'GET') {
        const userId = parseInt(volunteerStatsMatch[1], 10);
        const stats = AnalyticsQueries.getVolunteerStats(userId);
        return sendJson(res, 200, stats);
      }

      // 4. Users: Volunteers Directory
      if (pathname === '/api/volunteers' && method === 'GET') {
        const search = searchParams.get('search') || null;
        const dept = searchParams.get('dept') || null;
        const volunteers = UserQueries.getVolunteers(search, dept);
        return sendJson(res, 200, volunteers);
      }

      // 5. Users CRUD
      if (pathname === '/api/users' && method === 'GET') {
        const role = searchParams.get('role') || null;
        const users = UserQueries.getAll(role);
        return sendJson(res, 200, users);
      }

      if (pathname === '/api/users' && method === 'POST') {
        const body = await parseRequestBody(req);
        if (!body.name || !body.email || !body.roll_number) {
          return sendError(res, 400, 'Name, Email, and Roll/Student ID are required');
        }
        // Check if email or roll number already exists
        if (UserQueries.getByEmail(body.email)) {
          return sendError(res, 400, 'A user with this email address already exists');
        }
        if (UserQueries.getByRollNumber(body.roll_number)) {
          return sendError(res, 400, 'A student with this Roll/Student ID is already registered');
        }
        const newUser = UserQueries.create(body);
        return sendJson(res, 201, newUser);
      }

      const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
      if (userMatch) {
        const userId = parseInt(userMatch[1], 10);
        if (method === 'GET') {
          const user = UserQueries.getById(userId);
          if (!user) return sendError(res, 404, 'User not found');
          return sendJson(res, 200, user);
        }
        if (method === 'PUT') {
          const body = await parseRequestBody(req);
          const updated = UserQueries.update(userId, body);
          return sendJson(res, 200, updated);
        }
        if (method === 'DELETE') {
          const ok = UserQueries.delete(userId);
          if (!ok) return sendError(res, 404, 'User not found');
          return sendJson(res, 200, { success: true, message: 'User deleted' });
        }
      }

      // Notifications API
      if (pathname === '/api/notifications' && method === 'GET') {
        const user = await getCurrentUser();
        const userId = user ? user.id : (parseInt(searchParams.get('userId'), 10) || 1);
        const limit = parseInt(searchParams.get('limit'), 10) || 20;
        const notifications = NotificationQueries.getByUserId(userId, limit);
        const unreadCount = NotificationQueries.getUnreadCount(userId);
        return sendJson(res, 200, { unreadCount, notifications });
      }

      const notifReadMatch = pathname.match(/^\/api\/notifications\/(\d+)\/read$/);
      if (notifReadMatch && method === 'POST') {
        const notifId = parseInt(notifReadMatch[1], 10);
        const user = await getCurrentUser();
        const userId = user ? user.id : 1;
        NotificationQueries.markRead(notifId, userId);
        return sendJson(res, 200, { success: true });
      }

      if (pathname === '/api/notifications/read-all' && method === 'POST') {
        const user = await getCurrentUser();
        const userId = user ? user.id : 1;
        NotificationQueries.markAllRead(userId);
        return sendJson(res, 200, { success: true });
      }

      // 6. Events CRUD
      if (pathname === '/api/events' && method === 'GET') {
        const status = searchParams.get('status') || null;
        const search = searchParams.get('search') || null;
        const category = searchParams.get('category') || null;
        const events = EventQueries.getAll(status, search, category);
        return sendJson(res, 200, events);
      }

      if (pathname === '/api/events/upcoming' && method === 'GET') {
        const limit = parseInt(searchParams.get('limit'), 10) || 5;
        const events = EventQueries.getUpcoming(limit);
        return sendJson(res, 200, events);
      }

      if (pathname === '/api/events' && method === 'POST') {
        const adminUser = await requireAdmin();
        if (!adminUser) return;
        const body = await parseRequestBody(req);
        if (!body.title || !body.date || !body.location) {
          return sendError(res, 400, 'Title, Date, and Location are required');
        }
        const newEvent = EventQueries.create({ ...body, created_by: adminUser.id });
        // Notify all volunteers about new event drive
        NotificationQueries.broadcast({
          type: 'event',
          message: `New NSS Drive Announced: "${newEvent.title}" on ${newEvent.date}. RSVP now!`,
          role: 'volunteer'
        });
        return sendJson(res, 201, newEvent);
      }

      // Event Registration / RSVP
      const eventRegMatch = pathname.match(/^\/api\/events\/(\d+)\/register$/);
      if (eventRegMatch) {
        const eventId = parseInt(eventRegMatch[1], 10);
        if (method === 'POST') {
          const body = await parseRequestBody(req);
          const userId = body.user_id;
          if (!userId) return sendError(res, 400, 'User ID is required');
          const result = EventQueries.registerVolunteer(userId, eventId);
          const ev = EventQueries.getById(eventId);
          if (ev) {
            NotificationQueries.create({
              user_id: userId,
              type: 'rsvp',
              message: `Registered for "${ev.title}" on ${ev.date}. Please report on time!`
            });
          }
          return sendJson(res, 200, result);
        }
        if (method === 'DELETE') {
          const userIdParam = searchParams.get('userId');
          const userId = userIdParam ? parseInt(userIdParam, 10) : null;
          if (!userId) return sendError(res, 400, 'User ID is required');
          const result = EventQueries.unregisterVolunteer(userId, eventId);
          return sendJson(res, 200, result);
        }
      }

      const eventRegListMatch = pathname.match(/^\/api\/events\/(\d+)\/registrations$/);
      if (eventRegListMatch && method === 'GET') {
        const eventId = parseInt(eventRegListMatch[1], 10);
        const registrations = EventQueries.getRegistrations(eventId);
        return sendJson(res, 200, registrations);
      }

      const eventMatch = pathname.match(/^\/api\/events\/(\d+)$/);
      if (eventMatch) {
        const eventId = parseInt(eventMatch[1], 10);
        if (method === 'GET') {
          const ev = EventQueries.getById(eventId);
          if (!ev) return sendError(res, 404, 'Event not found');
          return sendJson(res, 200, ev);
        }
        if (method === 'PUT') {
          const adminUser = await requireAdmin();
          if (!adminUser) return;
          const body = await parseRequestBody(req);
          const updated = EventQueries.update(eventId, body);
          return sendJson(res, 200, updated);
        }
        if (method === 'DELETE') {
          const adminUser = await requireAdmin();
          if (!adminUser) return;
          const ok = EventQueries.delete(eventId);
          if (!ok) return sendError(res, 404, 'Event not found');
          return sendJson(res, 200, { success: true, message: 'Event deleted' });
        }
      }

      // 7. Attendance & Hours Tracking
      if (pathname === '/api/attendance' && method === 'GET') {
        const status = searchParams.get('status') || null;
        const userIdParam = searchParams.get('userId');
        const userId = userIdParam ? parseInt(userIdParam, 10) : null;
        if (userId) {
          const logs = AttendanceQueries.getByUserId(userId);
          return sendJson(res, 200, logs);
        }
        const logs = AttendanceQueries.getAll(status);
        return sendJson(res, 200, logs);
      }

      if (pathname === '/api/attendance/pending' && method === 'GET') {
        const pending = AttendanceQueries.getPendingQueue();
        return sendJson(res, 200, pending);
      }

      if (pathname === '/api/attendance' && method === 'POST') {
        const body = await parseRequestBody(req);
        if (!body.user_id || !body.event_id || !body.hours_logged) {
          return sendError(res, 400, 'Volunteer ID, Event ID, and Hours Logged are required');
        }
        const newLog = AttendanceQueries.create(body);
        const volunteer = UserQueries.getById(body.user_id);
        const ev = EventQueries.getById(body.event_id);
        // Notify admin about new submission needing approval
        NotificationQueries.create({
          user_id: 1, // Admin (Program Officer)
          type: 'pending_hours',
          message: `${volunteer ? volunteer.name : 'A volunteer'} logged ${body.hours_logged}h for "${ev ? ev.title : 'Event'}". Approval pending.`
        });
        return sendJson(res, 201, newLog);
      }

      // Bulk Approve Hours (Admin only)
      if (pathname === '/api/attendance/bulk-approve' && method === 'POST') {
        const adminUser = await requireAdmin();
        if (!adminUser) return;
        const body = await parseRequestBody(req);
        const adminId = adminUser.id || body.admin_id || 1;
        const result = AttendanceQueries.approveAllPending(adminId);
        return sendJson(res, 200, result);
      }

      // Approve Hours (Admin only)
      const approveMatch = pathname.match(/^\/api\/attendance\/(\d+)\/approve$/);
      if (approveMatch && method === 'POST') {
        const adminUser = await requireAdmin();
        if (!adminUser) return;
        const logId = parseInt(approveMatch[1], 10);
        const body = await parseRequestBody(req);
        const adminId = adminUser.id || body.admin_id || 1;
        const hoursApproved = body.hours_approved !== undefined ? Number(body.hours_approved) : null;
        const result = AttendanceQueries.approve(logId, adminId, hoursApproved);
        // Notify student about approved hours
        const log = AttendanceQueries.getById(logId);
        if (log) {
          NotificationQueries.create({
            user_id: log.user_id,
            type: 'approved',
            message: `Your attendance log for "${log.event_title}" was approved (${log.hours_approved || log.hours_logged}h credited).`
          });
        }
        return sendJson(res, 200, result);
      }

      // Reject Hours (Admin only)
      const rejectMatch = pathname.match(/^\/api\/attendance\/(\d+)\/reject$/);
      if (rejectMatch && method === 'POST') {
        const adminUser = await requireAdmin();
        if (!adminUser) return;
        const logId = parseInt(rejectMatch[1], 10);
        const body = await parseRequestBody(req);
        const adminId = adminUser.id || body.admin_id || 1;
        const reason = body.reason || 'Hours claim rejected by NSS Program Officer.';
        const log = AttendanceQueries.getById(logId);
        const result = AttendanceQueries.reject(logId, adminId, reason);
        if (log) {
          NotificationQueries.create({
            user_id: log.user_id,
            type: 'rejected',
            message: `Hours claim for "${log.event_title}" was declined: ${reason}`
          });
        }
        return sendJson(res, 200, result);
      }

      // 8. CSV Export (Admin only)
      if (pathname === '/api/export/volunteers-csv' && method === 'GET') {
        const adminUser = await requireAdmin();
        if (!adminUser) return;
        const volunteers = UserQueries.getVolunteers();
        const headers = [
          'Roll Number',
          'Full Name',
          'Email',
          'Phone',
          'Department',
          'Batch / Year',
          'Status',
          'Total Approved Hours',
          '120h Target Progress (%)',
          '120h Target Status',
          'Events Attended',
          'Registration Date'
        ];

        const csvRows = [headers.map(csvEscape).join(',')];
        for (const v of volunteers) {
          csvRows.push([
            csvEscape(v.roll_number),
            csvEscape(v.name),
            csvEscape(v.email),
            csvEscape(v.phone),
            csvEscape(v.department),
            csvEscape(v.year_batch),
            csvEscape(v.status),
            csvEscape(v.total_approved_hours),
            csvEscape(v.progress_pct + '%'),
            csvEscape(v.target_status),
            csvEscape(v.events_attended),
            csvEscape(v.created_at)
          ].join(','));
        }

        const csvContent = csvRows.join('\r\n');
        const filename = `NSS_Volunteers_Report_${new Date().toISOString().slice(0, 10)}.csv`;

        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': Buffer.byteLength(csvContent, 'utf-8')
        });
        return res.end(csvContent);
      }

      // Attendance Logs CSV Export (Admin only)
      if (pathname === '/api/export/attendance-csv' && method === 'GET') {
        const adminUser = await requireAdmin();
        if (!adminUser) return;
        const logs = AttendanceQueries.getAll();
        const headers = [
          'Log ID',
          'Volunteer Name',
          'Roll Number',
          'Department',
          'Event Title',
          'Event Category',
          'Event Date',
          'Hours Claimed',
          'Hours Approved',
          'Status',
          'Volunteer Reflection',
          'Submission Date',
          'Reviewer Name',
          'Rejection Reason'
        ];

        const csvRows = [headers.map(csvEscape).join(',')];
        for (const l of logs) {
          csvRows.push([
            csvEscape(l.id),
            csvEscape(l.volunteer_name),
            csvEscape(l.volunteer_roll),
            csvEscape(l.volunteer_dept),
            csvEscape(l.event_title),
            csvEscape(l.event_category),
            csvEscape(l.event_date),
            csvEscape(l.hours_logged),
            csvEscape(l.hours_approved || (l.status === 'approved' ? l.hours_logged : 0)),
            csvEscape(l.status),
            csvEscape(l.notes),
            csvEscape(l.submitted_at),
            csvEscape(l.reviewer_name || ''),
            csvEscape(l.rejection_reason || '')
          ].join(','));
        }

        const csvContent = csvRows.join('\r\n');
        const filename = `NSS_Attendance_Logs_${new Date().toISOString().slice(0, 10)}.csv`;

        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': Buffer.byteLength(csvContent, 'utf-8')
        });
        return res.end(csvContent);
      }

      // 9. Reset Demo Data
      if (pathname === '/api/reset-data' && method === 'POST') {
        seed();
        return sendJson(res, 200, { success: true, message: 'Database reset to initial demo state' });
      }

      return sendError(res, 404, 'API endpoint not found');
    } catch (err) {
      console.error('API Error:', err);
      return sendError(res, 400, err.message || 'Internal server error');
    }
  }

  // --- STATIC FILES SERVING ---
  let safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  if (safePath === '/' || safePath === '\\') {
    safePath = '/index.html';
  }

  const filePath = path.join(PUBLIC_DIR, safePath);

  // Security check to avoid directory traversal
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Access denied');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      // If it's an asset (image, script, style), return 404 so browsers can trigger onerror
      if (['.svg', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.css', '.js', '.map'].includes(ext)) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        return res.end('404 File Not Found');
      }

      // Fallback to index.html for SPA routing
      const indexPath = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexPath, (readErr, content) => {
        if (readErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          return res.end('404 Not Found');
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(content);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, { 'Content-Type': contentType });
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
});

function startServer(port = PORT, maxRetries = 10) {
  server.listen(port, () => {
    console.log(`=======================================================`);
    console.log(`   NSS Management System running on http://localhost:${port}`);
    console.log(`   Admin (NSS Officer) & Volunteer Roles Ready!`);
    console.log(`=======================================================`);
  });

  server.once('error', (err) => {
    if ((err.code === 'EADDRINUSE' || err.code === 'EACCES') && maxRetries > 0) {
      console.log(`Port ${port} unavailable (${err.code}), trying port ${port + 1}...`);
      startServer(port + 1, maxRetries - 1);
    } else {
      console.error('Server error:', err);
    }
  });
}

if (require.main === module) {
  startServer(Number(PORT));
}

module.exports = server;
