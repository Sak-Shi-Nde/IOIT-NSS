const { db, initDb, hashPassword, recalculateUserHours } = require('./db');

function seed() {
  console.log('--- Initializing NSS Management System for AISSMS IOIT, Pune ---');

  // Drop and recreate tables for clean initialization
  db.exec(`
    DROP TABLE IF EXISTS notifications;
    DROP TABLE IF EXISTS event_registrations;
    DROP TABLE IF EXISTS attendance_logs;
    DROP TABLE IF EXISTS events;
    DROP TABLE IF EXISTS users;
  `);

  initDb();

  // 1. Insert NSS Program Officer (Admin) - Mr. Sachin Kokane
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, roll_number, phone, department, year_batch, password_hash, blood_group, emergency_contact, role, status, total_approved_hours)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.0)
  `);

  const adminPasswordHash = hashPassword('admin123');

  insertUser.run(
    'Mr. Sachin Kokane',
    'sachin.kokane@aissmsioit.org',
    'AISSMS-NSS-PO',
    '+91 98220 12345',
    'NSS Unit, AISSMS IOIT Pune',
    'Program Officer',
    adminPasswordHash,
    'O+',
    '+91 020 26058877',
    'admin',
    'active'
  );

  // 2. Insert Initial AISSMS IOIT Student Volunteers (so student dashboards can be verified immediately)
  const defaultStudentHash = hashPassword('student123');

  const initialVolunteers = [
    {
      name: 'Aditya Patil',
      email: 'aditya.p@aissmsioit.org',
      roll: 'IOIT-CS-2024-012',
      phone: '+91 98230 11223',
      dept: 'Computer Engineering',
      batch: '3rd Year (2023-27)',
      blood: 'B+',
      contact: '+91 98230 00001',
      status: 'active'
    },
    {
      name: 'Tanvi Deshpande',
      email: 'tanvi.d@aissmsioit.org',
      roll: 'IOIT-IT-2024-045',
      phone: '+91 97654 22334',
      dept: 'Information Technology',
      batch: '3rd Year (2023-27)',
      blood: 'O+',
      contact: '+91 97654 00002',
      status: 'active'
    },
    {
      name: 'Pranav Kulkarni',
      email: 'pranav.k@aissmsioit.org',
      roll: 'IOIT-AIDS-2024-028',
      phone: '+91 99221 33445',
      dept: 'AI & Data Science',
      batch: '2nd Year (2024-28)',
      blood: 'A+',
      contact: '+91 99221 00003',
      status: 'active'
    },
    {
      name: 'Sayali Shinde',
      email: 'sayali.s@aissmsioit.org',
      roll: 'IOIT-ENTC-2024-067',
      phone: '+91 98812 44556',
      dept: 'Electronics & Telecom',
      batch: '2nd Year (2024-28)',
      blood: 'AB+',
      contact: '+91 98812 00004',
      status: 'active'
    },
    {
      name: 'Rohan Gaikwad',
      email: 'rohan.g@aissmsioit.org',
      roll: 'IOIT-ELEC-2024-019',
      phone: '+91 94230 55667',
      dept: 'Electrical Engineering',
      batch: '2nd Year (2024-28)',
      blood: 'O-',
      contact: '+91 94230 00005',
      status: 'active'
    }
  ];

  for (const v of initialVolunteers) {
    insertUser.run(
      v.name,
      v.email,
      v.roll,
      v.phone,
      v.dept,
      v.batch,
      defaultStudentHash,
      v.blood,
      v.contact,
      'volunteer',
      v.status
    );
  }

  // 3. Insert Real AISSMS IOIT NSS Events
  const insertEvent = db.prepare(`
    INSERT INTO events (title, description, category, date, time, location, expected_hours, max_volunteers, coordinator_name, coordinator_phone, status, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const events = [
    // Upcoming Drives
    {
      title: 'AISSMS IOIT Mega Blood Donation Camp (Sassoon Hospital)',
      description: 'Annual college blood donation camp organized by AISSMS IOIT NSS Unit in association with Sassoon General Hospital & Blood Bank, Pune. Volunteers manage registration, vitals triage, refreshments, and certificates.',
      category: 'Blood Donation',
      date: '2026-11-10',
      time: '09:00 AM - 04:00 PM',
      location: 'AISSMS IOIT Multi-Purpose Hall, Ground Floor',
      expected_hours: 6.0,
      max_volunteers: 40,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'upcoming'
    },
    {
      title: 'Swachh Wari & Mula-Mutha Riverbank Cleanup Drive',
      description: 'Environmental cleanliness drive and plastic waste segregation along the Mula-Mutha river promenade near Sangam bridge.',
      category: 'Cleanliness Drive',
      date: '2026-11-18',
      time: '07:30 AM - 11:30 AM',
      location: 'Sangam Ghat & Bund Garden Trail, Pune',
      expected_hours: 4.0,
      max_volunteers: 60,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'upcoming'
    },
    {
      title: 'Adopted Village Digital Literacy & Cyber Safety Workshop',
      description: 'Hands-on digital banking, UPI fraud prevention, and government citizen portal guidance for villagers in the AISSMS NSS adopted village.',
      category: 'Education & Literacy',
      date: '2026-11-25',
      time: '09:30 AM - 02:30 PM',
      location: 'Gram Panchayat Community Hall, Bori Village',
      expected_hours: 5.0,
      max_volunteers: 30,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'upcoming'
    },
    // Past Drives
    {
      title: 'Van Mahotsav: 300 Native Trees Plantation Drive',
      description: 'Mass native tree plantation marathon on the university hill slopes with pit digging, sapling planting, and bamboo guard installations.',
      category: 'Tree Plantation',
      date: '2026-10-12',
      time: '08:00 AM - 02:00 PM',
      location: 'Taljai Hills & Eco Park, Pune',
      expected_hours: 6.0,
      max_volunteers: 50,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'completed'
    },
    {
      title: 'Traffic Safety & Helmet Awareness Campaign with Pune Police',
      description: 'Street theater, flyer distribution, and helmet compliance drive at RTO and Shivaji Nagar junctions in collaboration with Pune Traffic Branch.',
      category: 'Awareness Rally',
      date: '2026-10-04',
      time: '08:30 AM - 12:30 PM',
      location: 'RTO Chowk to Sancheti Bridge, Pune',
      expected_hours: 4.0,
      max_volunteers: 50,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'completed'
    },
    {
      title: 'Disaster Management & First-Aid Simulation Drill',
      description: 'Comprehensive CPR, fire extinguisher operation, and triage transport training conducted with Pune Civil Defense officers.',
      category: 'Disaster Relief',
      date: '2026-09-22',
      time: '09:00 AM - 05:00 PM',
      location: 'AISSMS Campus Quad & Ground',
      expected_hours: 8.0,
      max_volunteers: 45,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'completed'
    },
    // Signature Screenshot 3 Drives
    {
      title: 'INDEPENDENCE DAY',
      description: 'Commemoration of Independence Day with flag hoisting, parade salute, and patriotic community engagement activities.',
      category: 'National Integration',
      date: 'August 15, 2025',
      time: '08:00 AM - 12:00 PM',
      location: 'AISSMS Main Campus Quadrangle, Pune',
      expected_hours: 4.0,
      max_volunteers: 80,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'completed'
    },
    {
      title: 'TIRANGA MARCH',
      description: 'Campus to city center awareness march carrying the national tricolor to celebrate national unity and youth social responsibility.',
      category: 'National Integration',
      date: 'August 15, 2025',
      time: '01:00 PM - 04:30 PM',
      location: 'Pune Heritage Trail to Shivaji Nagar',
      expected_hours: 4.0,
      max_volunteers: 100,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'completed'
    },
    {
      title: 'CLEANLINESS DRIVE',
      description: 'Swachhata Hi Seva community cleanliness and plastic-free campaign across adopted riverbanks and public transit stops.',
      category: 'Cleanliness Drive',
      date: 'September 27, 2025',
      time: '07:30 AM - 11:30 AM',
      location: 'Sangam Ghat & Mula-Mutha River Corridor',
      expected_hours: 4.0,
      max_volunteers: 60,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'completed'
    },
    {
      title: 'CYCLOTHON',
      description: 'Fit India green mobility cyclothon promoting eco-friendly urban commuting, physical fitness, and reduced carbon footprint.',
      category: 'Health & Fitness',
      date: 'September 27, 2025',
      time: '06:00 AM - 09:30 AM',
      location: 'Pune University Circle to AISSMS Campus',
      expected_hours: 4.0,
      max_volunteers: 50,
      coord_name: 'Mr. Sachin Kokane',
      coord_phone: '+91 98220 12345',
      status: 'completed'
    }
  ];

  for (const e of events) {
    insertEvent.run(
      e.title,
      e.description,
      e.category,
      e.date,
      e.time,
      e.location,
      e.expected_hours,
      e.max_volunteers,
      e.coord_name,
      e.coord_phone,
      e.status
    );
  }

  // 4. Seed Registrations for Upcoming Blood Donation Camp
  const insertReg = db.prepare(`
    INSERT INTO event_registrations (user_id, event_id, registered_at, status)
    VALUES (?, ?, datetime('now', 'localtime'), 'registered')
  `);

  insertReg.run(2, 1); // Aditya
  insertReg.run(3, 1); // Tanvi
  insertReg.run(4, 1); // Pranav

  // 5. Seed Attendance Logs for Past Events
  const insertLog = db.prepare(`
    INSERT INTO attendance_logs (user_id, event_id, hours_logged, hours_approved, activity_type, notes, status, submitted_at, reviewed_by, reviewed_at, rejection_reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Tanvi Deshpande (122.0 hrs - Target Completed)
  insertLog.run(3, 4, 6.0, 6.0, 'Team Lead', 'Supervised tree planting and boundary fencing at Taljai.', 'approved', '2026-10-12 16:00:00', 1, '2026-10-13 10:00:00', null);
  insertLog.run(3, 5, 4.0, 4.0, 'Field Volunteer', 'Traffic awareness poster exhibition at RTO chowk.', 'approved', '2026-10-04 14:00:00', 1, '2026-10-05 11:00:00', null);
  insertLog.run(3, 6, 8.0, 8.0, 'First Aid Support', 'Completed full day CPR simulation certification.', 'approved', '2026-09-22 18:00:00', 1, '2026-09-23 09:30:00', null);
  insertLog.run(3, 4, 52.0, 52.0, 'Residential Camp', 'AISSMS Special 7-Day Residential Rural Camp (Term 1) approved service credits.', 'approved', '2026-09-01 10:00:00', 1, '2026-09-02 11:00:00', null);
  insertLog.run(3, 6, 52.0, 52.0, 'Field Volunteer', 'Annual Community Health and Pulse Polio fieldwork credit.', 'approved', '2026-08-15 10:00:00', 1, '2026-08-16 11:00:00', null);

  // Aditya Patil (88.0 hrs - On Track)
  insertLog.run(2, 4, 6.0, 6.0, 'Field Volunteer', 'Planted 20 native trees and watered soil pits.', 'approved', '2026-10-12 16:00:00', 1, '2026-10-13 10:00:00', null);
  insertLog.run(2, 5, 4.0, 4.0, 'Registration Desk', 'Distributed road safety booklets at junction.', 'approved', '2026-10-04 14:00:00', 1, '2026-10-05 11:00:00', null);
  insertLog.run(2, 6, 8.0, 8.0, 'First Aid Support', 'Assisted medical triage team in mock drill.', 'approved', '2026-09-22 18:00:00', 1, '2026-09-23 09:30:00', null);
  insertLog.run(2, 4, 40.0, 40.0, 'Residential Camp', 'AISSMS NSS Village primary school painting drive.', 'approved', '2026-09-01 10:00:00', 1, '2026-09-02 11:00:00', null);
  insertLog.run(2, 6, 30.0, 30.0, 'Field Volunteer', 'Campus energy conservation audit project.', 'approved', '2026-08-15 10:00:00', 1, '2026-08-16 11:00:00', null);

  // Pranav Kulkarni (42.0 hrs)
  insertLog.run(4, 4, 6.0, 6.0, 'Field Volunteer', 'Sapling transport and tree trenching.', 'approved', '2026-10-12 16:00:00', 1, '2026-10-13 10:00:00', null);
  insertLog.run(4, 5, 4.0, 4.0, 'Field Volunteer', 'Participated in street play at Shivaji Nagar.', 'approved', '2026-10-04 14:00:00', 1, '2026-10-05 11:00:00', null);
  insertLog.run(4, 4, 32.0, 32.0, 'Residential Camp', 'Village solar streetlight survey project.', 'approved', '2026-09-01 10:00:00', 1, '2026-09-02 11:00:00', null);

  // 6. Pending Logs in queue for Mr. Sachin Kokane to review!
  insertLog.run(2, 4, 6.0, 6.0, 'Field Volunteer', 'Supervised tree guard installation for 25 saplings. Requesting hours approval.', 'pending', '2026-10-25 14:30:00', null, null, null);
  insertLog.run(4, 5, 4.0, 4.0, 'Logistics Support', 'Managed sound system and microphone logistics during traffic rally.', 'pending', '2026-10-26 10:15:00', null, null, null);
  insertLog.run(5, 6, 8.0, 8.0, 'First Aid Support', 'Full day participation in Civil Defense first aid training.', 'pending', '2026-10-27 16:45:00', null, null, null);

  // 7. Seed Initial In-App Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, type, message, read, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  // Notifications for Admin (Mr. Sachin Kokane, user_id: 1)
  insertNotif.run(1, 'pending_hours', 'Aditya Patil submitted 6.0h for "Cleanliness Drive". Review required.', 0, '2026-10-28 10:30:00');
  insertNotif.run(1, 'pending_hours', 'Sayali Shinde submitted 8.0h for "Health Camp". Review required.', 0, '2026-10-28 12:45:00');
  insertNotif.run(1, 'rsvp', 'New volunteer registration for "INDEPENDENCE DAY" drive.', 1, '2026-10-27 15:00:00');

  // Notifications for Volunteers
  insertNotif.run(2, 'approved', 'Your 6.0 hours claim for "Mega Tree Plantation Drive" has been approved!', 0, '2026-10-27 17:00:00');
  insertNotif.run(2, 'event', 'Upcoming Drive: INDEPENDENCE DAY on August 15, 2026. RSVP now!', 0, '2026-10-28 09:00:00');
  insertNotif.run(3, 'target', 'Congratulations Tanvi! You have successfully completed the 120-hour NSS target.', 0, '2026-10-27 18:00:00');

  // Recalculate hours
  const allUsers = db.prepare(`SELECT id FROM users`).all();
  for (const u of allUsers) {
    recalculateUserHours(u.id);
  }

  console.log('--- AISSMS IOIT NSS Database Initialized Successfully! ---');
  console.log('Admin (Program Officer): Mr. Sachin Kokane (AISSMS-NSS-PO / sachin.kokane@aissmsioit.org)');
  console.log('Password default: admin123 (or plain "admin")');
}

if (require.main === module) {
  seed();
}

module.exports = seed;
