# AISSMS IOIT NSS Management System (Full-Stack Portal)

A full-stack web application designed for the National Service Scheme (NSS) Unit at **AISSMS Institute of Information Technology (IOIT), Pune** (Affiliated with Savitribai Phule Pune University - SPPU).

---

## 🏛️ Features Overview

### 1. Modern Institutional UI (IIT Guwahati Portal Design)
- **Floating Pill Navigation Bar** with direct tabs: `HOME`, `OBJECTIVES`, `EVENTS`, `ACTIVITIES`, `TEAM`, and `MY HOURS`.
- **Hero Carousel Banner** with auto-rotation, smooth slide transitions, and call-to-action buttons.
- **Objectives Section** with 4 core pillars (*Promote Volunteerism*, *Develop Leadership Skills*, *Social Awareness*, *National Integration*).
- **Events Grid with Hover Overlay** ("*Click to view*"), green event dates, category badges, dynamic image selection, and full modal detail view.
- **Activities Section** with dark translucent category tags (*Awareness*, *Teaching*, *Welfare*, *Rural*).
- **Institutional Team Section** featuring Principal Dr. P. B. Mane, Program Officer Mr. Sachin Kokane, and Joint Student Coordinators.

### 2. Full-Stack Backend & Architecture
- **Server:** Node.js HTTP REST API (zero third-party web framework overhead).
- **Database:** SQLite (`nss.db`) with relational integrity, foreign key constraints, indexes, and automatic transaction recalculations.
- **Authentication & RBAC:**
  - Role-based route protection (`admin` vs `volunteer`).
  - Student volunteer self-registration and credential verification.
  - Quick persona switcher for live demonstrations between Officer and Volunteers.
- **120-Hour Statutory Tracking System:**
  - Real-time progress percentage toward the mandatory SPPU 120-hour NSS certificate.
  - Attendance log submission with hours claiming and reflection notes.
  - Program Officer review queue with one-click bulk approval or individual adjustment/rejection.
- **Real-Time Notification System:**
  - In-app notification bell with live unread badge count.
  - Automated event broadcasts when new drives are announced.
  - Instant alerts for RSVP confirmations, hours approvals, and rejection feedback.
- **Real-Time Search & Filtering:**
  - Live search on events by name, location, or description.
  - Volunteer directory search by name, roll ID, or engineering branch.
- **Reports & Exporting:**
  - Instant CSV exports for annual college audits (`NSS_Volunteers_Report.csv` and `NSS_Attendance_Logs.csv`).
  - Printable official SPPU NSS Certificate generator for students with ≥ 120 hours.

---

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or higher)
- npm

### 1. Install & Run Locally
```bash
# Start the local server
npm start
# Server starts on http://localhost:3001
```

### 2. Seed Sample Database
```bash
# Populate initial events, volunteers, attendance history, and notifications
npm run seed
```

### 3. Run Automated Tests
```bash
# Execute the native test suite
npm test
```

### 4. Docker Deployment
```bash
# Build and run with Docker Compose
docker-compose up -d --build
```
