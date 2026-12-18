const test = require('node:test');
const assert = require('node:assert/strict');
const { UserQueries, EventQueries, AttendanceQueries, AnalyticsQueries, NotificationQueries } = require('../db');

test('User Queries & Persona Authentications', () => {
  const admin = UserQueries.getById(1);
  assert.ok(admin, 'Admin persona should exist');
  assert.equal(admin.role, 'admin');

  const authUser = UserQueries.authenticate('sachin.kokane@aissmsioit.org', 'admin');
  assert.ok(authUser, 'Admin login should succeed');
  assert.equal(authUser.role, 'admin');

  const volunteers = UserQueries.getVolunteers();
  assert.ok(volunteers.length > 0, 'Volunteers should exist');
});

test('Events CRUD & Filters', () => {
  const allEvents = EventQueries.getAll();
  assert.ok(allEvents.length >= 4, 'Events list should contain seeded drives');

  const searchResults = EventQueries.getAll(null, 'Independence');
  assert.ok(searchResults.length >= 1, 'Search for Independence Day should find event');

  const upcoming = EventQueries.getUpcoming(3);
  assert.ok(Array.isArray(upcoming));
});

test('Notification System Queries', () => {
  const testNotif = NotificationQueries.create({
    user_id: 1,
    type: 'test',
    message: 'Automated test notification'
  });
  assert.ok(testNotif.id, 'Notification should be created');
  assert.equal(testNotif.message, 'Automated test notification');

  const unreadBefore = NotificationQueries.getUnreadCount(1);
  assert.ok(unreadBefore >= 1);

  NotificationQueries.markRead(testNotif.id, 1);
  const fetched = NotificationQueries.getById(testNotif.id);
  assert.equal(fetched.read, 1, 'Notification should be marked as read');
});

test('Analytics Calculation Integrity', () => {
  const adminStats = AnalyticsQueries.getAdminStats();
  assert.ok(adminStats.totalActiveVolunteers > 0);
  assert.ok(adminStats.totalHoursLoggedAcrossUnit >= 0);
});
