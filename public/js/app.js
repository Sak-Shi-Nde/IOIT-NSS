/**
 * NSS (National Service Scheme) Management System - Complete Client Application
 */

const App = {
  state: {
    currentUser: null,       // Active user object
    personas: [],           // All personas (admin + students)
    currentView: 'home',
    adminStats: null,
    volunteers: [],
    events: [],
    userRegisteredEventIds: [],
    attendanceQueue: [],
    studentStats: null,
    studentLogs: [],
    eventFilter: 'all',     // 'all' | 'upcoming' | 'completed'
    queueFilter: 'pending', // 'pending' | 'approved' | 'rejected'
    notifications: [],
    unreadNotifications: 0
  },

  // --------------------------------------------------------------------------
  // INITIALIZATION
  // --------------------------------------------------------------------------
  init: async function() {
    console.log('Initializing NSS Management Portal...');
    try {
      await this.loadPersonas();
      
      const savedUserId = localStorage.getItem('nss_active_user_id');
      if (savedUserId && this.state.personas.some(p => p.id === parseInt(savedUserId, 10))) {
        await this.setCurrentUser(parseInt(savedUserId, 10));
      } else {
        const adminPersona = this.state.personas.find(p => p.role === 'admin') || this.state.personas[0];
        if (adminPersona) {
          await this.setCurrentUser(adminPersona.id);
        }
      }

      this.startHeroCarousel();

      // Close dropdowns on outside click
      document.addEventListener('click', (e) => {
        const personaBtn = document.getElementById('persona-btn');
        const personaDropdown = document.getElementById('persona-dropdown');
        if (personaBtn && personaDropdown && !personaBtn.contains(e.target) && !personaDropdown.contains(e.target)) {
          personaDropdown.classList.add('hidden');
        }

        const notifBellBtn = document.getElementById('notif-bell-btn');
        const notifDropdown = document.getElementById('notif-dropdown');
        if (notifBellBtn && notifDropdown && !notifBellBtn.contains(e.target) && !notifDropdown.contains(e.target)) {
          notifDropdown.classList.add('hidden');
        }
      });

      // Periodic check for notifications
      setInterval(() => {
        if (this.state.currentUser) {
          this.loadNotifications();
        }
      }, 30000);

    } catch (err) {
      console.error('Initialization error:', err);
      this.showToast('Failed to initialize application: ' + err.message, 'error');
    }
  },

  // --------------------------------------------------------------------------
  // API FETCH HELPERS
  // --------------------------------------------------------------------------
  api: async function(endpoint, options = {}) {
    try {
      const res = await fetch(endpoint, {
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': this.state.currentUser ? String(this.state.currentUser.id) : '1',
          ...options.headers
        },
        ...options
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Server error occurred');
      }
      return data;
    } catch (err) {
      console.error(`API Error on ${endpoint}:`, err);
      throw err;
    }
  },

  // --------------------------------------------------------------------------
  // PERSONA & USER MANAGEMENT
  // --------------------------------------------------------------------------
  loadPersonas: async function() {
    const data = await this.api('/api/auth/personas');
    const personas = [];
    if (data.admin) personas.push(data.admin);
    if (Array.isArray(data.volunteers)) {
      personas.push(...data.volunteers);
    }
    this.state.personas = personas;
  },

  setCurrentUser: async function(userId) {
    const user = this.state.personas.find(p => p.id === userId);
    if (!user) return;

    this.state.currentUser = user;
    localStorage.setItem('nss_active_user_id', String(user.id));

    // Update Header User Profile Indicator
    const nameEl = document.getElementById('current-user-name');
    const roleEl = document.getElementById('current-user-role');
    const avatarEl = document.getElementById('current-user-avatar');
    const bannerIndicator = document.getElementById('role-indicator-text');
    const bannerExtra = document.getElementById('role-context-extra');
    const quickLogBtn = document.getElementById('btn-quick-log');

    const initials = user.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
    if (avatarEl) avatarEl.textContent = initials;
    if (nameEl) nameEl.textContent = user.name;

    if (user.role === 'admin') {
      if (roleEl) roleEl.textContent = 'NSS Officer (Admin)';
      if (bannerIndicator) bannerIndicator.innerHTML = '<span class="font-extrabold text-slate-800">Mr. Sachin Kokane</span> <span class="text-slate-400">•</span> <span class="text-blue-900 font-bold">NSS Program Officer</span>';
      if (bannerExtra) bannerExtra.innerHTML = `<span class="inline-flex items-center space-x-1.5 bg-blue-50 text-blue-900 font-bold px-2.5 py-1 rounded-md text-[11px] border border-blue-200"><span>⚡</span><span>Full Administrative Access</span></span>`;
      if (quickLogBtn) quickLogBtn.classList.add('hidden');
    } else {
      if (roleEl) roleEl.textContent = `Volunteer (${user.total_approved_hours.toFixed(1)}h / 120h)`;
      if (bannerIndicator) bannerIndicator.innerHTML = `<span class="font-extrabold text-slate-800">${this.escapeHtml(user.name)}</span> <span class="text-slate-400">•</span> Roll: <span class="font-mono font-bold text-nss-navy">${user.roll_number}</span>`;
      
      const pct = Math.min(100, Math.round((user.total_approved_hours / 120) * 100));
      const isCertified = user.total_approved_hours >= 120;
      if (bannerExtra) {
        bannerExtra.innerHTML = `
          <div class="flex items-center space-x-2">
            <span class="font-bold text-slate-600 text-[11px]">Target:</span>
            <span class="font-black ${isCertified ? 'text-emerald-700' : 'text-nss-navy'} text-xs">${user.total_approved_hours.toFixed(1)} / 120.0h</span>
            <div class="w-20 bg-slate-200 h-2 rounded-full overflow-hidden inline-block align-middle">
              <div class="${isCertified ? 'bg-emerald-600' : 'bg-nss-navy'} h-full rounded-full transition-all duration-500" style="width: ${pct}%"></div>
            </div>
            <span class="text-[11px] font-bold ${isCertified ? 'text-emerald-800 bg-emerald-50 border border-emerald-200' : 'text-blue-900 bg-blue-50 border border-blue-200'} px-1.5 py-0.2 rounded">${pct}%</span>
          </div>
        `;
      }
      if (quickLogBtn) quickLogBtn.classList.remove('hidden');
    }

    this.renderNavigation();
    await this.loadNotifications();
    await this.navigateTo(this.state.currentView || 'home');
  },

  switchUser: async function(userId) {
    document.getElementById('persona-dropdown')?.classList.add('hidden');
    await this.setCurrentUser(userId);
    this.showToast(`Switched active persona to ${this.state.currentUser.name} (${this.state.currentUser.role.toUpperCase()})`, 'info');
  },

  togglePersonaDropdown: function() {
    const el = document.getElementById('persona-dropdown');
    if (el) el.classList.toggle('hidden');
  },

  getDeptDotColor: function(dept) {
    if (!dept) return 'bg-slate-400';
    if (dept.includes('Computer')) return 'bg-blue-600';
    if (dept.includes('Information')) return 'bg-teal-600';
    if (dept.includes('AI') || dept.includes('Data')) return 'bg-indigo-600';
    if (dept.includes('Electronics') || dept.includes('Telecom')) return 'bg-purple-600';
    if (dept.includes('Electrical')) return 'bg-amber-500';
    if (dept.includes('Instrumentation')) return 'bg-orange-500';
    return 'bg-emerald-600';
  },

  // --------------------------------------------------------------------------
  // NOTIFICATIONS SYSTEM
  // --------------------------------------------------------------------------
  loadNotifications: async function() {
    if (!this.state.currentUser) return;
    try {
      const data = await this.api(`/api/notifications?userId=${this.state.currentUser.id}`);
      this.state.notifications = data.notifications || [];
      this.state.unreadNotifications = data.unreadCount || 0;
      this.renderNotificationBadge();
      this.renderNotificationList();
    } catch (err) {
      console.warn('Failed to load notifications:', err);
    }
  },

  renderNotificationBadge: function() {
    const badge = document.getElementById('notif-badge');
    const unreadTag = document.getElementById('notif-unread-tag');
    const count = this.state.unreadNotifications || 0;
    if (badge) {
      if (count > 0) {
        badge.textContent = count > 9 ? '9+' : String(count);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }
    if (unreadTag) {
      unreadTag.textContent = `${count} new`;
    }
  },

  renderNotificationList: function() {
    const listEl = document.getElementById('notif-list');
    if (!listEl) return;
    const notifs = this.state.notifications || [];
    if (!notifs.length) {
      listEl.innerHTML = `
        <div class="p-6 text-center text-slate-400">
          <p class="text-xs">No notifications yet.</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = notifs.map(n => {
      let icon = '🔔';
      let iconBg = 'bg-blue-100 text-blue-800';
      if (n.type === 'approved' || n.type === 'target') {
        icon = '✓';
        iconBg = 'bg-emerald-100 text-emerald-800';
      } else if (n.type === 'rejected') {
        icon = '✕';
        iconBg = 'bg-red-100 text-red-800';
      } else if (n.type === 'pending_hours') {
        icon = '⏱️';
        iconBg = 'bg-amber-100 text-amber-800';
      } else if (n.type === 'event' || n.type === 'rsvp') {
        icon = '📅';
        iconBg = 'bg-indigo-100 text-indigo-800';
      }

      return `
        <div onclick="App.markNotificationRead(${n.id})" class="p-3 hover:bg-slate-50 transition cursor-pointer flex items-start space-x-3 ${n.read ? 'opacity-70' : 'bg-blue-50/40'}">
          <div class="w-7 h-7 rounded-full ${iconBg} flex items-center justify-center font-bold text-xs flex-shrink-0 mt-0.5">
            ${icon}
          </div>
          <div class="flex-grow min-w-0">
            <p class="text-xs ${n.read ? 'text-slate-700 font-normal' : 'text-slate-900 font-bold'} leading-snug break-words">
              ${this.escapeHtml(n.message)}
            </p>
            <span class="text-[10px] text-slate-400 mt-1 block">
              ${n.created_at ? n.created_at.slice(0, 16) : 'Just now'}
            </span>
          </div>
          ${!n.read ? `<span class="w-2 h-2 rounded-full bg-blue-600 flex-shrink-0 mt-2"></span>` : ''}
        </div>
      `;
    }).join('');
  },

  toggleNotifDropdown: function() {
    const el = document.getElementById('notif-dropdown');
    if (!el) return;
    const isHidden = el.classList.contains('hidden');
    document.getElementById('persona-dropdown')?.classList.add('hidden');
    if (isHidden) {
      el.classList.remove('hidden');
      this.loadNotifications();
    } else {
      el.classList.add('hidden');
    }
  },

  markNotificationRead: async function(notifId) {
    try {
      await this.api(`/api/notifications/${notifId}/read`, { method: 'POST' });
      const notif = this.state.notifications.find(n => n.id === notifId);
      if (notif && !notif.read) {
        notif.read = 1;
        this.state.unreadNotifications = Math.max(0, this.state.unreadNotifications - 1);
        this.renderNotificationBadge();
        this.renderNotificationList();
      }
    } catch (err) {
      console.error('Error marking notification read:', err);
    }
  },

  markAllNotificationsRead: async function() {
    try {
      await this.api('/api/notifications/read-all', { method: 'POST' });
      this.state.notifications.forEach(n => n.read = 1);
      this.state.unreadNotifications = 0;
      this.renderNotificationBadge();
      this.renderNotificationList();
      this.showToast('All notifications marked as read', 'info');
    } catch (err) {
      console.error('Error marking all notifications read:', err);
    }
  },

  // --------------------------------------------------------------------------
  // HERO CAROUSEL (SCREENSHOT 1)
  // --------------------------------------------------------------------------
  heroSlides: [
    {
      bg: '/images/hero_volunteers.jpg',
      title1: 'VOLUNTEER WITH US',
      title2: 'MAKE A DIFFERENCE',
      subtitle: 'We invite all interested Faculty Members, Officers, Staff Members and Students to join NSS Cell as a Volunteer. Join here!',
      btnText: 'Join Now',
      btnAction: "App.openAuthModal('register')"
    },
    {
      bg: '/images/event_tiranga.jpg',
      title1: 'NOT ME BUT YOU',
      title2: 'COMMUNITY IN ACTION',
      subtitle: 'Dedicated to nation-building, social welfare, environment preservation, and blood donation across Pune and rural Maharashtra.',
      btnText: 'Explore Drives',
      btnAction: "App.navigateTo('events')"
    },
    {
      bg: '/images/obj_leadership.jpg',
      title1: '7-DAY SPECIAL CAMP',
      title2: 'RURAL TRANSFORMATION',
      subtitle: 'Building watershed Vanrai dams, tree plantations, digital literacy, and health camps in adopted village communities.',
      btnText: 'View Objectives',
      btnAction: "App.navigateTo('objectives')"
    }
  ],
  currentHeroSlide: 0,
  heroTimer: null,

  startHeroCarousel: function() {
    if (this.heroTimer) clearInterval(this.heroTimer);
    this.heroTimer = setInterval(() => {
      this.nextHeroSlide();
    }, 6000);
    this.updateHeroSlide();
  },

  setHeroSlide: function(index) {
    this.currentHeroSlide = index % this.heroSlides.length;
    this.updateHeroSlide();
    this.startHeroCarousel();
  },

  nextHeroSlide: function() {
    this.currentHeroSlide = (this.currentHeroSlide + 1) % this.heroSlides.length;
    this.updateHeroSlide();
  },

  prevHeroSlide: function() {
    this.currentHeroSlide = (this.currentHeroSlide - 1 + this.heroSlides.length) % this.heroSlides.length;
    this.updateHeroSlide();
    this.startHeroCarousel();
  },

  updateHeroSlide: function() {
    const slide = this.heroSlides[this.currentHeroSlide];
    if (!slide) return;
    const bg = document.getElementById('hero-bg-slide');
    const t1 = document.getElementById('hero-title-1');
    const t2 = document.getElementById('hero-title-2');
    const sub = document.getElementById('hero-subtitle');
    const btnContainer = document.querySelector('#view-home .pt-3');

    if (bg) bg.style.backgroundImage = `url('${slide.bg}')`;
    if (t1) t1.textContent = slide.title1;
    if (t2) t2.textContent = slide.title2;
    if (sub) sub.textContent = slide.subtitle;
    if (btnContainer) {
      btnContainer.innerHTML = `<button onclick="${slide.btnAction}" class="bg-[#4CAF50] hover:bg-[#43A047] text-white font-extrabold text-sm sm:text-base px-8 py-3 rounded-lg shadow-xl hover:shadow-2xl transition transform hover:-translate-y-0.5">${slide.btnText}</button>`;
    }

    [0, 1, 2].forEach(idx => {
      const dot = document.getElementById(`hero-dot-${idx}`);
      if (!dot) return;
      if (idx === this.currentHeroSlide) {
        dot.className = 'w-8 h-2.5 rounded-full bg-blue-500 shadow-sm transition-all duration-300 cursor-pointer';
      } else {
        dot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400/80 hover:bg-white transition-all duration-300 cursor-pointer';
      }
    });
  },

  // --------------------------------------------------------------------------
  // NAVIGATION & VIEWS
  // --------------------------------------------------------------------------
  renderNavigation: function() {
    const isAdmin = this.state.currentUser && this.state.currentUser.role === 'admin';
    const mobileNav = document.getElementById('mobile-bottom-nav');

    if (mobileNav) {
      mobileNav.innerHTML = `
        <button onclick="App.navigateTo('home')" class="flex flex-col items-center py-1 text-xs text-slate-500 hover:text-blue-900 transition">
          <span class="text-base leading-none">🏛️</span>
          <span class="text-[10px] mt-0.5 uppercase font-bold">Home</span>
        </button>
        <button onclick="App.navigateTo('objectives')" class="flex flex-col items-center py-1 text-xs text-slate-500 hover:text-blue-900 transition">
          <span class="text-base leading-none">🎯</span>
          <span class="text-[10px] mt-0.5 uppercase font-bold">Objectives</span>
        </button>
        <button onclick="App.navigateTo('events')" class="flex flex-col items-center py-1 text-xs text-slate-500 hover:text-blue-900 transition">
          <span class="text-base leading-none">📅</span>
          <span class="text-[10px] mt-0.5 uppercase font-bold">Events</span>
        </button>
        <button onclick="App.navigateTo('activities')" class="flex flex-col items-center py-1 text-xs text-slate-500 hover:text-blue-900 transition">
          <span class="text-base leading-none">📋</span>
          <span class="text-[10px] mt-0.5 uppercase font-bold">Activities</span>
        </button>
        <button onclick="App.navigateTo('team')" class="flex flex-col items-center py-1 text-xs text-slate-500 hover:text-blue-900 transition">
          <span class="text-base leading-none">👥</span>
          <span class="text-[10px] mt-0.5 uppercase font-bold">Team</span>
        </button>
        <button onclick="App.navigateTo('my-hours')" class="flex flex-col items-center py-1 text-xs text-[#0A3981] font-black transition">
          <span class="text-base leading-none">⏱️</span>
          <span class="text-[10px] mt-0.5 uppercase font-extrabold">${isAdmin ? 'Admin' : 'My Hours'}</span>
        </button>
      `;
    }
  },

  navigateTo: async function(view) {
    this.state.currentView = view;
    const isAdmin = this.state.currentUser && this.state.currentUser.role === 'admin';

    const allViews = [
      'view-home',
      'view-objectives',
      'view-events',
      'view-activities',
      'view-team',
      'view-wings',
      'view-gallery',
      'view-admin-dashboard',
      'view-volunteer-dashboard',
      'view-volunteers',
      'view-queue',
      'view-history'
    ];
    allViews.forEach(v => {
      document.getElementById(v)?.classList.add('hidden');
    });

    // Update Floating Pill Navbar active state
    document.querySelectorAll('.iitg-nav-item').forEach(el => el.classList.remove('active'));
    
    let activeNavKey = view;
    if (['dashboard', 'queue', 'volunteers', 'history'].includes(view)) {
      activeNavKey = 'my-hours';
    }
    const activePill = document.getElementById(`pill-nav-${activeNavKey}`);
    if (activePill) activePill.classList.add('active');

    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (view === 'home') {
      document.getElementById('view-home')?.classList.remove('hidden');
      this.api('/api/analytics/admin').then(stats => {
        const homeVol = document.getElementById('home-stat-volunteers');
        if (homeVol) homeVol.textContent = `${stats.totalActiveVolunteers}+`;
        const homeHrs = document.getElementById('home-stat-hours');
        if (homeHrs) homeHrs.textContent = `${Math.round(stats.totalHoursLoggedAcrossUnit)}+`;
      }).catch(() => {});
    } else if (view === 'objectives') {
      document.getElementById('view-objectives')?.classList.remove('hidden');
    } else if (view === 'activities') {
      document.getElementById('view-activities')?.classList.remove('hidden');
    } else if (view === 'team') {
      document.getElementById('view-team')?.classList.remove('hidden');
    } else if (view === 'wings') {
      document.getElementById('view-wings')?.classList.remove('hidden');
    } else if (view === 'gallery') {
      document.getElementById('view-gallery')?.classList.remove('hidden');
    } else if (view === 'my-hours' || view === 'dashboard') {
      if (isAdmin) {
        document.getElementById('view-admin-dashboard')?.classList.remove('hidden');
        await this.loadAdminDashboard();
      } else {
        document.getElementById('view-volunteer-dashboard')?.classList.remove('hidden');
        await this.loadVolunteerDashboard();
      }
    } else if (view === 'volunteers') {
      if (!isAdmin) {
        this.showToast('Volunteer Directory is restricted to NSS Officers.', 'error');
        return this.navigateTo('my-hours');
      }
      document.getElementById('view-volunteers')?.classList.remove('hidden');
      await this.loadVolunteersDirectory();
    } else if (view === 'events') {
      document.getElementById('view-events')?.classList.remove('hidden');
      const btnAdminCreate = document.getElementById('btn-admin-create-event');
      if (btnAdminCreate) {
        btnAdminCreate.style.display = isAdmin ? 'flex' : 'none';
      }
      await this.loadEvents();
    } else if (view === 'queue') {
      if (!isAdmin) {
        this.showToast('Hours Approval Queue is restricted to NSS Officers.', 'error');
        return this.navigateTo('my-hours');
      }
      document.getElementById('view-queue')?.classList.remove('hidden');
      await this.loadHoursQueue();
    } else if (view === 'history') {
      document.getElementById('view-history')?.classList.remove('hidden');
      await this.loadStudentHistory();
    }
  },

  // --------------------------------------------------------------------------
  // ADMIN DASHBOARD
  // --------------------------------------------------------------------------
  loadAdminDashboard: async function() {
    try {
      const stats = await this.api('/api/analytics/admin');
      this.state.adminStats = stats;

      document.getElementById('kpi-volunteers-count').textContent = stats.totalActiveVolunteers;
      document.getElementById('kpi-total-hours').textContent = stats.totalHoursLoggedAcrossUnit.toFixed(1);
      document.getElementById('kpi-target-rate').textContent = `${stats.completionRatePercent}%`;
      document.getElementById('kpi-completed-ratio').textContent = `${stats.targetCompletedCount} / ${stats.totalActiveVolunteers} Certified`;
      document.getElementById('kpi-pending-queue').textContent = stats.pendingApprovalsCount;

      const navBadge = document.getElementById('nav-pending-badge');
      if (navBadge) {
        navBadge.textContent = stats.pendingApprovalsCount;
        navBadge.style.display = stats.pendingApprovalsCount > 0 ? 'inline-block' : 'none';
      }
      const adminPendingBadge = document.getElementById('admin-pending-badge');
      if (adminPendingBadge) adminPendingBadge.textContent = stats.pendingApprovalsCount;

      // Render Upcoming Events Snapshot (3 items)
      const upcomingEvents = await this.api('/api/events/upcoming?limit=3');
      const upcomingContainer = document.getElementById('admin-upcoming-events-list');
      if (upcomingContainer) {
        if (!upcomingEvents.length) {
          upcomingContainer.innerHTML = `<div class="p-4 text-center text-xs text-slate-500">No upcoming events scheduled. Click "Create New Event" to add one!</div>`;
        } else {
          upcomingContainer.innerHTML = upcomingEvents.map(ev => `
            <div class="p-4 hover:bg-slate-50 transition flex items-center justify-between">
              <div class="flex items-start space-x-3">
                <div class="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 flex flex-col items-center justify-center flex-shrink-0">
                  <span class="text-[10px] font-bold uppercase">${new Date(ev.date).toLocaleString('default', { month: 'short' })}</span>
                  <span class="text-base font-black leading-none">${new Date(ev.date).getDate()}</span>
                </div>
                <div>
                  <div class="flex items-center space-x-2">
                    <span class="text-xs font-bold text-slate-800">${this.escapeHtml(ev.title)}</span>
                    <span class="text-[10px] font-semibold bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full">${ev.category}</span>
                  </div>
                  <p class="text-xs text-slate-500 mt-0.5 flex items-center space-x-2">
                    <span>📍 ${this.escapeHtml(ev.location)}</span>
                    <span>•</span>
                    <span>⏱️ ${ev.expected_hours}h Credit</span>
                    <span>•</span>
                    <span class="text-emerald-700 font-semibold">👥 ${ev.registered_count || 0} Registered</span>
                  </p>
                </div>
              </div>
              <div class="flex items-center space-x-1.5">
                <button onclick="App.openEventRoster(${ev.id}, '${this.escapeHtml(ev.title)}')" class="text-xs text-blue-700 hover:text-blue-900 font-semibold px-2 py-1 bg-blue-50 rounded-md">
                  Roster (${ev.registered_count || 0})
                </button>
                <button onclick="App.openEditEventModal(${ev.id})" class="text-xs text-slate-700 hover:text-nss-navy font-semibold px-2 py-1 bg-slate-100 rounded-md">
                  Manage
                </button>
              </div>
            </div>
          `).join('');
        }
      }

      // Render Quick Pending Queue Widget (3 items)
      const pendingQueue = await this.api('/api/attendance/pending');
      this.state.attendanceQueue = pendingQueue;
      const quickPendingContainer = document.getElementById('admin-quick-pending-list');
      if (quickPendingContainer) {
        if (!pendingQueue.length) {
          quickPendingContainer.innerHTML = `
            <div class="p-6 text-center text-xs text-slate-500">
              <span class="text-emerald-600 font-bold">✓ Zero backlog!</span> All submitted hours have been reviewed.
            </div>
          `;
        } else {
          quickPendingContainer.innerHTML = pendingQueue.slice(0, 3).map(item => `
            <div class="p-4 hover:bg-slate-50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div class="flex items-center space-x-2">
                  <span class="font-bold text-xs text-slate-900">${this.escapeHtml(item.volunteer_name)}</span>
                  <span class="text-[11px] font-mono text-slate-500">(${item.volunteer_roll})</span>
                  <span class="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                    Claiming ${item.hours_logged}h (${item.activity_type || 'Volunteer'})
                  </span>
                </div>
                <p class="text-xs text-slate-600 mt-1 font-medium">Event: ${this.escapeHtml(item.event_title)}</p>
                <p class="text-[11px] text-slate-500 italic mt-0.5">"${this.escapeHtml(item.notes || 'No reflection notes provided')}"</p>
              </div>

              <div class="flex items-center space-x-2 flex-shrink-0">
                <button onclick="App.approveHours(${item.id})" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-lg text-xs shadow-sm transition flex items-center space-x-1">
                  <span>✓ Approve</span>
                </button>
                <button onclick="App.promptRejectHours(${item.id})" class="bg-red-50 hover:bg-red-100 text-red-700 font-semibold px-2.5 py-1.5 rounded-lg text-xs transition">
                  Reject
                </button>
              </div>
            </div>
          `).join('');
        }
      }

      // Render Top Volunteers Leaderboard
      const topVolContainer = document.getElementById('admin-top-volunteers-list');
      if (topVolContainer && stats.topVolunteers) {
        topVolContainer.innerHTML = stats.topVolunteers.map((vol, idx) => {
          const pct = Math.min(100, Math.round((vol.total_approved_hours / 120) * 100));
          const isCertified = vol.total_approved_hours >= 120;
          const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `${idx + 1}`));
          return `
            <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 hover:bg-white hover:shadow-xs transition">
              <div class="flex items-center justify-between mb-1.5">
                <div class="flex items-center space-x-2.5">
                  <span class="w-6 h-6 rounded-lg ${idx < 3 ? 'bg-amber-100 text-amber-900 border border-amber-300' : 'bg-slate-200 text-slate-700'} text-xs flex items-center justify-center font-bold flex-shrink-0">
                    ${medal}
                  </span>
                  <div>
                    <div class="text-xs font-black text-slate-800 flex items-center space-x-1">
                      <span>${this.escapeHtml(vol.name)}</span>
                      ${isCertified ? '<span title="120h Annual Target Fulfilled!">🏅</span>' : ''}
                    </div>
                    <div class="text-[10px] text-slate-500 font-medium">${vol.department}</div>
                  </div>
                </div>
                <div class="text-right">
                  <span class="text-xs font-black ${isCertified ? 'text-emerald-700' : 'text-nss-navy'}">
                    ${vol.total_approved_hours.toFixed(1)}h
                  </span>
                  <span class="text-[10px] text-slate-400 block">${pct}% of 120h</span>
                </div>
              </div>
              <div class="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden">
                <div class="${isCertified ? 'bg-emerald-600' : 'bg-blue-900'} h-1.5 rounded-full" style="width: ${pct}%"></div>
              </div>
            </div>
          `;
        }).join('');
      }

      // Render Category Breakdown
      const catContainer = document.getElementById('admin-category-breakdown');
      if (catContainer && stats.categoryStats) {
        const maxHours = Math.max(...stats.categoryStats.map(c => c.total_hours), 1);
        catContainer.innerHTML = stats.categoryStats.slice(0, 5).map(cat => {
          const widthPct = Math.round((cat.total_hours / maxHours) * 100);
          return `
            <div>
              <div class="flex justify-between text-xs mb-1">
                <span class="font-medium text-slate-700">${cat.category}</span>
                <span class="font-bold text-slate-900">${cat.total_hours} hrs</span>
              </div>
              <div class="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div class="bg-nss-navy h-2 rounded-full" style="width: ${widthPct}%"></div>
              </div>
            </div>
          `;
        }).join('');
      }

    } catch (err) {
      console.error('Failed to load admin dashboard:', err);
    }
  },

  // --------------------------------------------------------------------------
  // VOLUNTEER DASHBOARD (STUDENT VIEW)
  // --------------------------------------------------------------------------
  loadVolunteerDashboard: async function() {
    if (!this.state.currentUser) return;
    try {
      const stats = await this.api(`/api/analytics/volunteer/${this.state.currentUser.id}`);
      this.state.studentStats = stats;
      this.state.userRegisteredEventIds = stats.registeredEventIds || [];

      // Update student greeting & profile
      const firstName = stats.user.name.split(' ')[0];
      document.getElementById('vol-dash-greeting').textContent = `Welcome back, ${firstName}!`;
      document.getElementById('vol-dash-roll').textContent = stats.user.roll_number;
      document.getElementById('vol-dash-sub').textContent = `${stats.user.department} • ${stats.user.year_batch} (Blood: ${stats.user.blood_group || 'O+'})`;

      // Update 120-hour requirement progress
      document.getElementById('vol-approved-hours').textContent = stats.approvedHours.toFixed(1);
      document.getElementById('vol-progress-pct').textContent = `${stats.progressPercent}%`;
      document.getElementById('vol-progress-bar-text').textContent = `${stats.approvedHours.toFixed(1)} / 120.0 Hours`;
      document.getElementById('vol-progress-bar').style.width = `${stats.progressPercent}%`;

      const circle = document.getElementById('vol-progress-circle');
      if (circle) {
        const circumference = 2 * Math.PI * 42;
        const offset = circumference - (stats.progressPercent / 100) * circumference;
        circle.style.strokeDashoffset = Math.max(0, offset);
        circle.style.stroke = stats.targetAchieved ? '#10b981' : '#0b2545';
      }

      this.updateMilestoneBadges(stats.approvedHours);

      const remainingEl = document.getElementById('vol-remaining-text');
      const milestoneBadge = document.getElementById('vol-milestone-badge');
      const certBtn = document.getElementById('vol-view-cert-btn');

      if (stats.targetAchieved) {
        remainingEl.innerHTML = `🎉 <strong>Congratulations!</strong> You have fulfilled the 120-hour National Service requirement! Your official certificate is ready.`;
        if (milestoneBadge) {
          milestoneBadge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800';
          milestoneBadge.textContent = '🏅 Requirement Achieved!';
        }
        if (certBtn) certBtn.classList.remove('hidden');
      } else {
        remainingEl.innerHTML = `🎯 <strong>${stats.remainingHours.toFixed(1)} hours</strong> remaining to fulfill annual NSS certification requirement.`;
        if (milestoneBadge) {
          milestoneBadge.className = stats.approvedHours >= 60 ? 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-900' : 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900';
          milestoneBadge.textContent = stats.approvedHours >= 60 ? 'On Track' : 'Needs Hours';
        }
        if (certBtn) certBtn.classList.remove('hidden');
      }

      const pendingBadge = document.getElementById('vol-pending-hours-badge');
      if (pendingBadge) {
        if (stats.pendingHours > 0) {
          pendingBadge.classList.remove('hidden');
          pendingBadge.textContent = `+${stats.pendingHours.toFixed(1)}h Pending Admin Review`;
        } else {
          pendingBadge.classList.add('hidden');
        }
      }

      // Render Next Upcoming Event
      const nextEventContent = document.getElementById('vol-next-event-content');
      if (nextEventContent) {
        if (stats.nextUpcomingEvent) {
          const ev = stats.nextUpcomingEvent;
          const isRegistered = this.state.userRegisteredEventIds.includes(ev.id);
          nextEventContent.innerHTML = `
            <div class="mt-2">
              <div class="flex items-center justify-between">
                <h4 class="font-extrabold text-base sm:text-lg text-slate-900">${this.escapeHtml(ev.title)}</h4>
                ${isRegistered ? '<span class="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">✓ Registered</span>' : ''}
              </div>
              <p class="text-xs text-slate-600 line-clamp-2 mt-1">${this.escapeHtml(ev.description || '')}</p>
              
              <div class="grid grid-cols-2 gap-2 mt-3 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                <div>
                  <span class="text-slate-400 block text-[10px] uppercase font-bold">Date & Time</span>
                  <span class="font-semibold text-slate-800">📅 ${ev.date} (${ev.time})</span>
                </div>
                <div>
                  <span class="text-slate-400 block text-[10px] uppercase font-bold">Hours Earned</span>
                  <span class="font-black text-emerald-700">⏱️ ${ev.expected_hours} Hours Credit</span>
                </div>
                <div class="col-span-2">
                  <span class="text-slate-400 block text-[10px] uppercase font-bold">Location</span>
                  <span class="font-semibold text-slate-800">📍 ${this.escapeHtml(ev.location)}</span>
                </div>
              </div>

              <div class="mt-3 flex items-center justify-between">
                <button onclick="App.toggleEventRegistration(${ev.id})" class="px-3 py-1.5 rounded-lg text-xs font-bold transition ${isRegistered ? 'bg-slate-200 hover:bg-slate-300 text-slate-700' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}">
                  ${isRegistered ? 'Cancel Registration' : 'Register for this Event (RSVP)'}
                </button>
              </div>
            </div>
          `;
        } else {
          nextEventContent.innerHTML = `<p class="text-xs text-slate-500 py-4">No upcoming events currently scheduled.</p>`;
        }
      }

      // Render Recent Submissions
      const recentContainer = document.getElementById('vol-recent-logs-list');
      if (recentContainer) {
        if (!stats.recentLogs.length) {
          recentContainer.innerHTML = `<div class="p-4 text-center text-xs text-slate-500">You haven't logged any hours yet. Click "+ Log Event Hours" to start!</div>`;
        } else {
          recentContainer.innerHTML = stats.recentLogs.map(log => `
            <div class="py-3 flex items-center justify-between">
              <div>
                <div class="flex items-center space-x-2">
                  <span class="font-bold text-xs text-slate-800">${this.escapeHtml(log.event_title)}</span>
                  <span class="text-[10px] text-slate-400">${log.event_date || ''}</span>
                </div>
                <div class="text-[11px] text-slate-500 mt-0.5">
                  Role: <strong>${this.escapeHtml(log.activity_type || 'Volunteer')}</strong> • Claimed: <strong>${log.hours_logged}h</strong>
                </div>
                ${log.rejection_reason ? `<div class="text-[10px] text-red-600 font-semibold mt-0.5">Feedback: ${this.escapeHtml(log.rejection_reason)}</div>` : ''}
              </div>
              <div>
                ${this.renderStatusBadge(log.status)}
              </div>
            </div>
          `).join('');
        }
      }

    } catch (err) {
      console.error('Failed to load volunteer dashboard:', err);
    }
  },

  updateMilestoneBadges: function(hours) {
    const milestones = [
      { id: 'milestone-25', target: 25 },
      { id: 'milestone-60', target: 60 },
      { id: 'milestone-90', target: 90 },
      { id: 'milestone-120', target: 120 }
    ];

    milestones.forEach(m => {
      const el = document.getElementById(m.id);
      if (!el) return;
      if (hours >= m.target) {
        el.className = 'p-2 rounded-xl bg-amber-50 border-2 border-amber-400 text-center font-bold text-nss-navy shadow-sm';
      } else {
        el.className = 'p-2 rounded-xl bg-slate-50 border border-slate-200 text-center opacity-60';
      }
    });
  },

  // --------------------------------------------------------------------------
  // VOLUNTEER DIRECTORY (ADMIN)
  // --------------------------------------------------------------------------
  loadVolunteersDirectory: async function() {
    try {
      const volunteers = await this.api('/api/volunteers');
      this.state.volunteers = volunteers;
      this.renderVolunteersTable(volunteers);
    } catch (err) {
      console.error('Failed to load volunteer directory:', err);
    }
  },

  renderVolunteersTable: function(volunteers) {
    const tbody = document.getElementById('volunteers-table-body');
    const emptyState = document.getElementById('volunteers-empty-state');
    if (!tbody) return;

    if (!volunteers.length) {
      tbody.innerHTML = '';
      if (emptyState) emptyState.classList.remove('hidden');
      return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    tbody.innerHTML = volunteers.map(v => {
      const pct = Math.min(100, Math.round((v.total_approved_hours / 120) * 100));
      const initials = v.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
      const isCompleted = v.total_approved_hours >= 120;
      const dotColor = this.getDeptDotColor(v.department);
      
      let statusBadgeClass = 'bg-slate-100 text-slate-700 border border-slate-200';
      if (v.target_status === 'Completed') statusBadgeClass = 'bg-emerald-100 text-emerald-800 font-bold border border-emerald-300';
      else if (v.target_status === 'On Track') statusBadgeClass = 'bg-blue-100 text-blue-800 font-semibold border border-blue-200';
      else statusBadgeClass = 'bg-amber-100 text-amber-800 border border-amber-200';

      return `
        <tr class="hover:bg-blue-50/40 transition">
          <td class="px-4 sm:px-6 py-4">
            <div class="flex items-center space-x-3">
              <div class="w-9 h-9 rounded-xl bg-nss-navy text-white text-xs font-bold flex items-center justify-center flex-shrink-0 shadow-xs border border-white/20">
                ${initials}
              </div>
              <div>
                <div class="font-extrabold text-slate-900">${this.escapeHtml(v.name)}</div>
                <div class="text-[11px] text-slate-500 font-medium">${this.escapeHtml(v.email)}</div>
              </div>
            </div>
          </td>

          <td class="px-4 py-4">
            <span class="font-mono text-xs font-bold bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">
              ${this.escapeHtml(v.roll_number)}
            </span>
          </td>

          <td class="px-4 py-4">
            <div class="flex items-center space-x-1.5">
              <span class="w-2 h-2 rounded-full ${dotColor} flex-shrink-0"></span>
              <span class="text-xs font-bold text-slate-800">${this.escapeHtml(v.department)}</span>
            </div>
            <div class="text-[11px] text-slate-500 pl-3.5">${this.escapeHtml(v.year_batch)}</div>
          </td>

          <td class="px-4 py-4 text-xs text-slate-600">
            <a href="tel:${this.escapeHtml(v.phone)}" class="text-slate-800 hover:text-blue-700 font-medium hover:underline block">${this.escapeHtml(v.phone)}</a>
            <span class="inline-block mt-0.5 px-2 py-0.2 rounded-full bg-red-50 text-red-700 text-[10px] font-bold border border-red-200">
              Blood: ${v.blood_group || 'O+'}
            </span>
          </td>

          <td class="px-4 py-4 text-center">
            <div class="text-sm font-black ${isCompleted ? 'text-emerald-700' : 'text-slate-900'}">
              ${v.total_approved_hours.toFixed(1)} <span class="text-[11px] font-normal text-slate-500">hrs</span>
            </div>
          </td>

          <td class="px-4 py-4">
            <div class="w-32 mx-auto">
              <div class="flex justify-between text-[10px] font-bold mb-1">
                <span class="${isCompleted ? 'text-emerald-700 font-extrabold' : 'text-slate-700'}">${pct}%</span>
                <span class="text-slate-400">/ 120h</span>
              </div>
              <div class="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                <div class="${isCompleted ? 'bg-emerald-600' : 'bg-nss-navy'} h-2 rounded-full transition-all duration-500" style="width: ${pct}%"></div>
              </div>
              <div class="mt-1 text-center">
                <span class="text-[9px] px-2 py-0.5 rounded-full ${statusBadgeClass}">
                  ${v.target_status}
                </span>
              </div>
            </div>
          </td>

          <td class="px-4 sm:px-6 py-4 text-right space-x-1.5 whitespace-nowrap">
            <button onclick="App.openStudentTranscript(${v.id})" title="View Official Service Transcript (Form A)" class="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition inline-flex items-center space-x-1 border border-slate-200 shadow-2xs">
              <span>📄</span>
              <span>Form A</span>
            </button>
            <button onclick="App.previewStudentCertificate(${v.id})" title="View Certificate" class="px-2.5 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg text-xs font-bold transition inline-flex items-center space-x-1 border border-amber-300 shadow-2xs">
              <span>🏅</span>
              <span>Cert</span>
            </button>
            <button onclick="App.deleteVolunteer(${v.id}, '${this.escapeHtml(v.name)}')" title="Delete Volunteer" class="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition inline-flex">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  },

  filterVolunteers: function() {
    const searchVal = document.getElementById('vol-search-input')?.value.toLowerCase().trim() || '';
    const deptVal = document.getElementById('vol-dept-filter')?.value || 'all';
    const statusVal = document.getElementById('vol-status-filter')?.value || 'all';

    let filtered = [...this.state.volunteers];

    if (searchVal) {
      filtered = filtered.filter(v => 
        v.name.toLowerCase().includes(searchVal) ||
        v.roll_number.toLowerCase().includes(searchVal) ||
        v.email.toLowerCase().includes(searchVal)
      );
    }

    if (deptVal !== 'all') {
      filtered = filtered.filter(v => v.department.toLowerCase().includes(deptVal.toLowerCase()));
    }

    if (statusVal === 'completed') {
      filtered = filtered.filter(v => v.total_approved_hours >= 120);
    } else if (statusVal === 'ontrack') {
      filtered = filtered.filter(v => v.total_approved_hours >= 60 && v.total_approved_hours < 120);
    } else if (statusVal === 'needs') {
      filtered = filtered.filter(v => v.total_approved_hours < 60);
    }

    this.renderVolunteersTable(filtered);
  },

  exportVolunteersCsv: function() {
    window.location.href = '/api/export/volunteers-csv';
    this.showToast('NSS Volunteer Directory CSV downloaded successfully!', 'success');
  },

  exportAttendanceCsv: function() {
    window.location.href = '/api/export/attendance-csv';
    this.showToast('NSS Attendance & Hours Log CSV downloaded successfully!', 'success');
  },

  // --------------------------------------------------------------------------
  // EVENT CALENDAR & PLANNER (CRUD)
  // --------------------------------------------------------------------------
  loadEvents: async function() {
    try {
      const events = await this.api('/api/events');
      this.state.events = events;
      if (this.state.currentUser && this.state.currentUser.role === 'volunteer') {
        const stats = await this.api(`/api/analytics/volunteer/${this.state.currentUser.id}`);
        this.state.userRegisteredEventIds = stats.registeredEventIds || [];
      }
      this.renderEventsGrid(events);
    } catch (err) {
      console.error('Failed to load events:', err);
    }
  },

  getEventImage: function(ev) {
    const title = (ev.title || '').toLowerCase();
    const cat = (ev.category || '').toLowerCase();
    if (title.includes('independence')) return '/images/event_independence.jpg';
    if (title.includes('tiranga') || title.includes('march') || title.includes('rally')) return '/images/event_tiranga.jpg';
    if (title.includes('clean') || title.includes('swachh')) return '/images/event_cleanliness.jpg';
    if (title.includes('cyclo') || title.includes('cycle') || title.includes('fit')) return '/images/event_cyclothon.jpg';
    if (title.includes('tree') || title.includes('environment')) return '/images/act_environment.jpg';
    if (title.includes('blood') || cat.includes('health')) return '/images/act_blood.jpg';
    if (title.includes('teach') || title.includes('literacy')) return '/images/act_teaching.jpg';
    if (title.includes('felicitation') || title.includes('achiever')) return '/images/act_felicitation.jpg';
    if (title.includes('camp') || title.includes('village')) return '/images/obj_awareness.jpg';
    return '/images/hero_volunteers.jpg';
  },

  openEventDetails: function(eventId) {
    const ev = this.state.events.find(e => e.id === eventId);
    if (!ev) return;
    const modal = document.getElementById('modal-event-details');
    if (!modal) return;

    const img = document.getElementById('detail-ev-img');
    const cat = document.getElementById('detail-ev-category');
    const title = document.getElementById('detail-ev-title');
    const date = document.getElementById('detail-ev-date');
    const desc = document.getElementById('detail-ev-desc');
    const loc = document.getElementById('detail-ev-loc');
    const hours = document.getElementById('detail-ev-hours');
    const coord = document.getElementById('detail-ev-coord');
    const actions = document.getElementById('detail-ev-action-btn');

    if (img) img.src = this.getEventImage(ev);
    if (cat) cat.textContent = ev.category || 'NSS DRIVE';
    if (title) title.textContent = ev.title;
    
    const d = new Date(ev.date);
    const dateStr = isNaN(d.getTime()) ? ev.date : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    if (date) date.textContent = `${dateStr} • ${ev.time || '09:00 AM'}`;
    if (desc) desc.textContent = ev.description || 'Community service drive organized by NSS AISSMS IOIT Unit A-01.';
    if (loc) loc.textContent = ev.location;
    if (hours) hours.textContent = `${ev.expected_hours} Hours Credit towards 120h Target`;
    if (coord) coord.textContent = ev.coordinator_name || 'Mr. Sachin Kokane (Program Officer)';

    const isAdmin = this.state.currentUser && this.state.currentUser.role === 'admin';
    const isRegistered = this.state.userRegisteredEventIds.includes(ev.id);
    const isPast = ev.status === 'completed';

    if (actions) {
      if (isAdmin) {
        actions.innerHTML = `
          <div class="flex items-center space-x-2">
            <button onclick="App.closeModals(); App.openEventRoster(${ev.id}, '${this.escapeHtml(ev.title)}')" class="bg-blue-50 text-[#0A3981] font-bold text-xs px-3 py-1.5 rounded-lg border border-blue-200 hover:bg-blue-100">
              👥 View Roster (${ev.registered_count || 0})
            </button>
            <button onclick="App.closeModals(); App.openEditEventModal(${ev.id})" class="bg-slate-100 text-slate-700 font-bold text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-200">
              Edit
            </button>
          </div>
        `;
      } else {
        actions.innerHTML = `
          <div class="flex items-center space-x-2">
            ${!isPast ? `
              <button onclick="App.toggleEventRegistration(${ev.id}); App.closeModals();" class="text-xs font-bold px-4 py-2 rounded-xl transition ${isRegistered ? 'bg-slate-200 hover:bg-slate-300 text-slate-700' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}">
                ${isRegistered ? 'Cancel RSVP' : 'Register for Event (RSVP)'}
              </button>
            ` : `<span class="text-xs text-slate-400">Drive Concluded</span>`}
            <button onclick="App.closeModals(); App.openLogHoursForEvent(${ev.id})" class="bg-amber-400 hover:bg-amber-500 text-[#0A3981] font-bold px-3 py-2 rounded-xl text-xs transition">
              + Log Hours
            </button>
          </div>
        `;
      }
    }

    modal.classList.remove('hidden');
  },

  onEventSearchInput: function() {
    this.renderEventsGrid(this.state.events);
  },

  renderEventsGrid: function(events) {
    const grid = document.getElementById('events-grid');
    if (!grid) return;

    let filtered = [...events];
    if (this.state.eventFilter === 'upcoming') {
      filtered = filtered.filter(e => e.status === 'upcoming');
    } else if (this.state.eventFilter === 'completed') {
      filtered = filtered.filter(e => e.status === 'completed');
    }

    const searchInput = document.getElementById('ev-search-input');
    const query = (searchInput?.value || '').trim().toLowerCase();
    if (query) {
      filtered = filtered.filter(e =>
        (e.title || '').toLowerCase().includes(query) ||
        (e.location || '').toLowerCase().includes(query) ||
        (e.category || '').toLowerCase().includes(query) ||
        (e.description || '').toLowerCase().includes(query)
      );
    }

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="col-span-full bg-white rounded-2xl p-10 text-center border border-slate-200 shadow-sm">
          <p class="text-sm font-semibold text-slate-500">No events found under the selected category.</p>
        </div>
      `;
      return;
    }

    const isAdmin = this.state.currentUser && this.state.currentUser.role === 'admin';

    grid.innerHTML = filtered.map(ev => {
      const isPast = ev.status === 'completed';
      const isRegistered = this.state.userRegisteredEventIds.includes(ev.id);
      
      const d = new Date(ev.date);
      const formattedDate = isNaN(d.getTime()) 
        ? ev.date 
        : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      const registeredCount = ev.registered_count || 0;
      const maxVol = ev.max_volunteers || 50;

      return `
        <!-- Event Card matching Screenshot 3 -->
        <div class="bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between overflow-hidden group">
          
          <!-- Image with Hover Overlay "Click to view" -->
          <div class="relative h-48 sm:h-52 overflow-hidden bg-slate-900 cursor-pointer" onclick="App.openEventDetails(${ev.id})">
            <img src="${this.getEventImage(ev)}" alt="${this.escapeHtml(ev.title)}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500">
            
            <div class="iitg-event-hover-overlay">
              <div class="iitg-view-box">Click to view</div>
            </div>
            
            <span class="absolute top-2.5 right-2.5 bg-black/60 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
              ${ev.status.toUpperCase()}
            </span>
          </div>

          <!-- Deep Blue Uppercase Title & Green Date -->
          <div class="p-4 flex-grow flex flex-col justify-between text-center cursor-pointer" onclick="App.openEventDetails(${ev.id})">
            <div>
              <h3 class="font-black text-sm sm:text-base text-[#0A3981] group-hover:text-blue-700 transition uppercase tracking-wide leading-snug line-clamp-2">
                ${this.escapeHtml(ev.title)}
              </h3>
              <p class="text-xs sm:text-sm font-bold text-[#2E7D32] mt-2">
                ${formattedDate}
              </p>
            </div>
            
            <div class="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span class="truncate max-w-[130px]">📍 ${this.escapeHtml(ev.location)}</span>
              <span class="font-bold text-[#0A3981] bg-blue-50 px-2 py-0.5 rounded">⏱️ ${ev.expected_hours}h</span>
            </div>
          </div>

          <!-- Quick Action Footer -->
          <div class="bg-slate-50 px-4 py-2.5 border-t border-slate-100 flex items-center justify-between">
            ${isAdmin ? `
              <div class="flex items-center space-x-1.5 w-full justify-between">
                <button onclick="App.openEventRoster(${ev.id}, '${this.escapeHtml(ev.title)}')" class="text-xs font-bold text-[#0A3981] bg-white px-2 py-1 rounded-md border border-slate-200 hover:bg-blue-50 transition">
                  👥 Roster (${registeredCount})
                </button>
                <div class="space-x-1">
                  <button onclick="App.openEditEventModal(${ev.id})" class="text-xs font-semibold px-2 py-1 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition">Edit</button>
                  <button onclick="App.deleteEvent(${ev.id}, '${this.escapeHtml(ev.title)}')" class="text-xs text-red-600 hover:bg-red-50 p-1 rounded-md transition" title="Delete">✕</button>
                </div>
              </div>
            ` : `
              <div class="flex items-center justify-between w-full">
                ${!isPast ? `
                  <button onclick="App.toggleEventRegistration(${ev.id})" class="text-xs font-bold px-3 py-1.5 rounded-lg transition shadow-2xs ${isRegistered ? 'bg-slate-200 hover:bg-slate-300 text-slate-700' : 'bg-[#2E7D32] hover:bg-green-800 text-white'}">
                    ${isRegistered ? 'Cancel RSVP' : '+ Register (RSVP)'}
                  </button>
                ` : `<span class="text-xs text-slate-400 font-medium">Drive Concluded</span>`}
                <button onclick="App.openEventDetails(${ev.id})" class="text-xs font-bold text-[#0A3981] hover:underline flex items-center space-x-1">
                  <span>View Details</span>
                  <span>→</span>
                </button>
              </div>
            `}
          </div>

        </div>
      `;
    }).join('');
  },

  filterEvents: function(filter) {
    this.state.eventFilter = filter;
    ['all', 'upcoming', 'completed'].forEach(f => {
      const btn = document.getElementById(`ev-tab-${f}`);
      if (!btn) return;
      if (f === filter) {
        btn.className = 'px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold bg-nss-navy text-white shadow-xs transition';
      } else {
        btn.className = 'px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition';
      }
    });
    this.renderEventsGrid(this.state.events);
  },

  toggleEventRegistration: async function(eventId) {
    if (!this.state.currentUser) return;
    const isRegistered = this.state.userRegisteredEventIds.includes(eventId);

    try {
      if (isRegistered) {
        await this.api(`/api/events/${eventId}/register?userId=${this.state.currentUser.id}`, {
          method: 'DELETE'
        });
        this.showToast('Registration cancelled for this event.', 'info');
      } else {
        await this.api(`/api/events/${eventId}/register`, {
          method: 'POST',
          body: JSON.stringify({ user_id: this.state.currentUser.id })
        });
        this.showToast('Successfully registered for event! Your spot is confirmed.', 'success');
      }
      await this.loadEvents();
      if (this.state.currentView === 'dashboard') await this.loadVolunteerDashboard();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  openEventRoster: async function(eventId, title) {
    try {
      const registrations = await this.api(`/api/events/${eventId}/registrations`);
      document.getElementById('roster-event-title').textContent = title;
      document.getElementById('roster-total-count').textContent = registrations.length;

      const tbody = document.getElementById('roster-table-body');
      if (tbody) {
        if (!registrations.length) {
          tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-xs text-slate-500">No students registered yet for this event.</td></tr>`;
        } else {
          tbody.innerHTML = registrations.map(r => `
            <tr class="hover:bg-slate-50">
              <td class="px-4 py-3 font-semibold text-slate-900">${this.escapeHtml(r.name)}</td>
              <td class="px-4 py-3 font-mono text-slate-600">${this.escapeHtml(r.roll_number)}</td>
              <td class="px-4 py-3 text-slate-600">${this.escapeHtml(r.department)}</td>
              <td class="px-4 py-3 text-slate-600">${this.escapeHtml(r.phone)}</td>
              <td class="px-4 py-3 text-center font-bold text-red-600">${r.blood_group || 'O+'}</td>
            </tr>
          `).join('');
        }
      }
      document.getElementById('modal-event-roster')?.classList.remove('hidden');
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  // --------------------------------------------------------------------------
  // HOURS APPROVAL QUEUE (ADMIN)
  // --------------------------------------------------------------------------
  loadHoursQueue: async function() {
    try {
      const allLogs = await this.api(`/api/attendance?status=${this.state.queueFilter}`);
      this.state.attendanceQueue = allLogs;
      this.renderQueueList(allLogs);

      const pendingLogs = await this.api('/api/attendance/pending');
      document.getElementById('queue-count-pending').textContent = pendingLogs.length;

      const bulkBtn = document.getElementById('btn-bulk-approve');
      if (bulkBtn) {
        bulkBtn.style.display = (this.state.queueFilter === 'pending' && pendingLogs.length > 0) ? 'flex' : 'none';
        bulkBtn.textContent = `✓ Approve All Pending (${pendingLogs.length})`;
      }
    } catch (err) {
      console.error('Failed to load hours queue:', err);
    }
  },

  renderQueueList: function(logs) {
    const list = document.getElementById('queue-list');
    const emptyState = document.getElementById('queue-empty-state');
    if (!list) return;

    if (!logs.length) {
      list.innerHTML = '';
      if (emptyState) emptyState.classList.remove('hidden');
      return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    list.innerHTML = logs.map(item => {
      const isPending = item.status === 'pending';
      const isApproved = item.status === 'approved';
      const initials = (item.volunteer_name || 'V').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
      const accentClass = isPending ? 'nss-accent-amber' : (isApproved ? 'nss-accent-emerald' : 'nss-accent-red');

      return `
        <div class="nss-card ${accentClass} p-5 hover:border-slate-300 transition flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="flex-grow">
            <!-- Student Header -->
            <div class="flex flex-wrap items-center gap-2 mb-2">
              <div class="w-8 h-8 rounded-xl bg-nss-navy text-white font-bold flex items-center justify-center text-xs flex-shrink-0 shadow-2xs">
                ${initials}
              </div>
              <span class="font-extrabold text-sm sm:text-base text-slate-900">${this.escapeHtml(item.volunteer_name)}</span>
              <span class="text-xs font-mono font-bold bg-slate-100 text-slate-800 px-2 py-0.5 rounded border border-slate-200">${item.volunteer_roll}</span>
              <span class="text-xs text-slate-500 font-medium">${this.escapeHtml(item.volunteer_dept || '')}</span>
              <span class="text-xs font-black bg-blue-100 text-blue-900 px-2.5 py-0.5 rounded-full border border-blue-200">
                Claiming: ${item.hours_logged} Hours
              </span>
              <span class="text-xs font-semibold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200">
                Role: ${this.escapeHtml(item.activity_type || 'Field Volunteer')}
              </span>
            </div>

            <!-- Event Line -->
            <div class="text-xs sm:text-sm font-bold text-nss-navy flex items-center space-x-2 mt-1">
              <span>📍 Event:</span>
              <span class="underline decoration-blue-300 underline-offset-2">${this.escapeHtml(item.event_title)}</span>
              <span class="text-slate-400">•</span>
              <span class="text-slate-500 font-normal">Category: ${this.escapeHtml(item.event_category || 'Service')}</span>
            </div>

            <!-- Reflection Quote Box -->
            <div class="mt-2.5 text-xs bg-amber-50/60 border-l-4 border-amber-400 p-3 rounded-r-xl text-slate-700">
              <span class="font-bold text-amber-900 block text-[10px] uppercase tracking-wider">Volunteer Reflection & Activity Summary:</span>
              <p class="italic mt-0.5 text-slate-800 leading-relaxed">"${this.escapeHtml(item.notes || 'No description provided')}"</p>
            </div>

            <div class="flex items-center space-x-3 text-[11px] text-slate-400 mt-2 font-medium">
              <span>📅 Submitted: ${item.submitted_at}</span>
              ${item.reviewed_at ? `<span>• Reviewed by ${this.escapeHtml(item.reviewer_name || 'Admin')} at ${item.reviewed_at}</span>` : ''}
            </div>

            ${item.rejection_reason ? `
              <div class="text-xs text-red-800 bg-red-50 p-2.5 rounded-lg mt-2 border border-red-200 font-medium">
                <strong>Rejection Reason:</strong> ${this.escapeHtml(item.rejection_reason)}
              </div>
            ` : ''}
          </div>

          <div class="flex items-center space-x-2 flex-shrink-0 self-start md:self-center">
            ${isPending ? `
              <button onclick="App.approveHours(${item.id})" class="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs sm:text-sm shadow-sm transition flex items-center space-x-1.5 hover:scale-102">
                <span>✓</span>
                <span>Approve (${item.hours_logged}h)</span>
              </button>
              <button onclick="App.promptRejectHours(${item.id})" class="bg-red-50 hover:bg-red-100 text-red-700 font-bold px-3 py-2.5 rounded-xl text-xs sm:text-sm transition border border-red-200">
                Reject
              </button>
            ` : `
              <div class="scale-105">
                ${this.renderStatusBadge(item.status)}
              </div>
            `}
          </div>
        </div>
      `;
    }).join('');
  },

  filterQueue: function(status) {
    this.state.queueFilter = status;
    ['pending', 'approved', 'rejected'].forEach(s => {
      const btn = document.getElementById(`queue-filter-${s}`);
      if (!btn) return;
      if (s === status) {
        btn.className = 'px-3.5 py-1.5 rounded-lg font-bold bg-white text-nss-navy shadow-xs transition';
      } else {
        btn.className = 'px-3.5 py-1.5 rounded-lg font-semibold text-slate-600 hover:text-slate-900 transition';
      }
    });
    this.loadHoursQueue();
  },

  approveHours: async function(logId) {
    try {
      await this.api(`/api/attendance/${logId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ admin_id: this.state.currentUser ? this.state.currentUser.id : 1 })
      });
      this.showToast('Hours successfully approved and credited to volunteer!', 'success');
      await this.loadPersonas();
      if (this.state.currentView === 'queue') await this.loadHoursQueue();
      else if (this.state.currentView === 'dashboard') await this.loadAdminDashboard();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  bulkApproveHours: async function() {
    if (!confirm('Are you sure you want to approve all pending hours in the queue?')) return;
    try {
      const res = await this.api('/api/attendance/bulk-approve', {
        method: 'POST',
        body: JSON.stringify({ admin_id: this.state.currentUser ? this.state.currentUser.id : 1 })
      });
      this.showToast(`Successfully approved ${res.count} pending hours submissions!`, 'success');
      await this.loadPersonas();
      if (this.state.currentView === 'queue') await this.loadHoursQueue();
      else if (this.state.currentView === 'dashboard') await this.loadAdminDashboard();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  promptRejectHours: function(logId) {
    document.getElementById('reject-log-id').value = String(logId);
    document.getElementById('reject-reason-text').value = '';
    document.getElementById('modal-reject-reason')?.classList.remove('hidden');
  },

  handleRejectSubmit: async function(e) {
    e.preventDefault();
    const logId = document.getElementById('reject-log-id').value;
    const reason = document.getElementById('reject-reason-text').value.trim();

    try {
      await this.api(`/api/attendance/${logId}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          admin_id: this.state.currentUser ? this.state.currentUser.id : 1,
          reason
        })
      });
      this.closeModals();
      this.showToast('Attendance submission rejected with constructive feedback.', 'info');
      await this.loadPersonas();
      if (this.state.currentView === 'queue') await this.loadHoursQueue();
      else if (this.state.currentView === 'dashboard') await this.loadAdminDashboard();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  // --------------------------------------------------------------------------
  // VOLUNTEER HISTORY (STUDENT)
  // --------------------------------------------------------------------------
  loadStudentHistory: async function() {
    if (!this.state.currentUser) return;
    try {
      const logs = await this.api(`/api/attendance?userId=${this.state.currentUser.id}`);
      this.state.studentLogs = logs;
      const tbody = document.getElementById('student-history-table-body');
      if (!tbody) return;

      if (!logs.length) {
        tbody.innerHTML = `<tr><td colspan="5" class="p-8 text-center text-xs text-slate-500">No hours logged yet.</td></tr>`;
        return;
      }

      tbody.innerHTML = logs.map(item => `
        <tr class="hover:bg-slate-50/80 transition">
          <td class="px-4 sm:px-6 py-3.5">
            <div class="font-bold text-slate-900">${this.escapeHtml(item.event_title)}</div>
            <div class="text-[11px] text-slate-500">${this.escapeHtml(item.event_category || 'Service')} • ${this.escapeHtml(item.activity_type || 'Field Volunteer')}</div>
          </td>
          <td class="px-4 py-3.5 text-xs text-slate-700">
            ${item.event_date || item.submitted_at.slice(0, 10)}
          </td>
          <td class="px-4 py-3.5 text-center font-black text-slate-900 text-xs">
            ${item.hours_logged.toFixed(1)} hrs
          </td>
          <td class="px-4 py-3.5">
            ${this.renderStatusBadge(item.status)}
          </td>
          <td class="px-4 py-3.5 text-xs text-slate-600">
            <p class="italic">"${this.escapeHtml(item.notes || '')}"</p>
            ${item.rejection_reason ? `<p class="text-red-600 font-semibold mt-1">Rejection Reason: ${this.escapeHtml(item.rejection_reason)}</p>` : ''}
            ${item.reviewer_name ? `<p class="text-[10px] text-slate-400 mt-0.5">Reviewed by ${this.escapeHtml(item.reviewer_name)}</p>` : ''}
          </td>
        </tr>
      `).join('');
    } catch (err) {
      console.error('Failed to load student history:', err);
    }
  },

  // --------------------------------------------------------------------------
  // MODALS & FORMS
  // --------------------------------------------------------------------------
  closeModals: function() {
    document.querySelectorAll('[id^="modal-"]').forEach(m => m.classList.add('hidden'));
  },

  openCollegeDetailsModal: function() {
    document.getElementById('modal-college-details')?.classList.remove('hidden');
  },

  openLogHoursModal: async function() {
    const events = this.state.events.length ? this.state.events : await this.api('/api/events');
    const select = document.getElementById('log-event-id');
    if (select) {
      select.innerHTML = events.map(e => `
        <option value="${e.id}" data-hours="${e.expected_hours}" data-date="${e.date}">
          ${this.escapeHtml(e.title)} (${e.date} • ${e.expected_hours} hrs)
        </option>
      `).join('');
    }
    const dateInput = document.getElementById('log-date');
    if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);
    this.onLogEventSelected();

    document.getElementById('modal-log-hours')?.classList.remove('hidden');
  },

  openLogHoursForEvent: async function(eventId) {
    await this.openLogHoursModal();
    const select = document.getElementById('log-event-id');
    if (select) {
      select.value = String(eventId);
      this.onLogEventSelected();
    }
  },

  onLogEventSelected: function() {
    const select = document.getElementById('log-event-id');
    const hoursInput = document.getElementById('log-hours');
    const dateInput = document.getElementById('log-date');
    if (!select || !select.selectedOptions[0]) return;

    const opt = select.selectedOptions[0];
    const defaultHours = opt.getAttribute('data-hours');
    const defaultDate = opt.getAttribute('data-date');
    if (defaultHours && hoursInput) hoursInput.value = defaultHours;
    if (defaultDate && dateInput) dateInput.value = defaultDate;
  },

  handleLogHoursSubmit: async function(e) {
    e.preventDefault();
    if (!this.state.currentUser) return;

    const eventId = parseInt(document.getElementById('log-event-id').value, 10);
    const hours = parseFloat(document.getElementById('log-hours').value);
    const activityType = document.getElementById('log-activity-type')?.value || 'Field Volunteer';
    const notes = document.getElementById('log-notes').value.trim();

    try {
      await this.api('/api/attendance', {
        method: 'POST',
        body: JSON.stringify({
          user_id: this.state.currentUser.id,
          event_id: eventId,
          hours_logged: hours,
          activity_type: activityType,
          notes
        })
      });
      this.closeModals();
      this.showToast('Hours claim submitted successfully! Awaiting NSS Officer approval.', 'success');
      await this.loadVolunteerDashboard();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  openCreateEventModal: function() {
    document.getElementById('event-edit-id').value = '';
    document.getElementById('modal-event-title').textContent = 'Create New NSS Event';
    document.getElementById('form-event').reset();
    document.getElementById('event-date').value = new Date().toISOString().slice(0, 10);
    document.getElementById('modal-event')?.classList.remove('hidden');
  },

  openEditEventModal: async function(eventId) {
    const ev = await this.api(`/api/events/${eventId}`);
    document.getElementById('event-edit-id').value = String(ev.id);
    document.getElementById('modal-event-title').textContent = 'Edit NSS Event';
    document.getElementById('event-title').value = ev.title;
    document.getElementById('event-category').value = ev.category;
    document.getElementById('event-hours').value = ev.expected_hours;
    document.getElementById('event-date').value = ev.date;
    document.getElementById('event-time').value = ev.time;
    document.getElementById('event-location').value = ev.location;
    document.getElementById('event-max-volunteers').value = ev.max_volunteers || 50;
    document.getElementById('event-coord-name').value = ev.coordinator_name || '';
    document.getElementById('event-coord-phone').value = ev.coordinator_phone || '';
    document.getElementById('event-status').value = ev.status;
    document.getElementById('event-desc').value = ev.description || '';
    document.getElementById('modal-event')?.classList.remove('hidden');
  },

  handleEventFormSubmit: async function(e) {
    e.preventDefault();
    const editId = document.getElementById('event-edit-id').value;
    const payload = {
      title: document.getElementById('event-title').value.trim(),
      category: document.getElementById('event-category').value,
      expected_hours: parseFloat(document.getElementById('event-hours').value),
      date: document.getElementById('event-date').value,
      time: document.getElementById('event-time').value.trim(),
      location: document.getElementById('event-location').value.trim(),
      max_volunteers: parseInt(document.getElementById('event-max-volunteers').value, 10),
      coordinator_name: document.getElementById('event-coord-name')?.value.trim() || '',
      coordinator_phone: document.getElementById('event-coord-phone')?.value.trim() || '',
      status: document.getElementById('event-status').value,
      description: document.getElementById('event-desc').value.trim(),
      created_by: this.state.currentUser ? this.state.currentUser.id : 1
    };

    try {
      if (editId) {
        await this.api(`/api/events/${editId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        this.showToast('Event updated successfully!', 'success');
      } else {
        await this.api('/api/events', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        this.showToast('New event created and added to planner!', 'success');
      }
      this.closeModals();
      await this.loadEvents();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  toggleEventStatus: async function(eventId, newStatus) {
    try {
      await this.api(`/api/events/${eventId}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus })
      });
      this.showToast(`Event status marked as ${newStatus}`, 'info');
      await this.loadEvents();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  deleteEvent: async function(eventId, title) {
    if (!confirm(`Are you sure you want to delete the event "${title}"?`)) return;
    try {
      await this.api(`/api/events/${eventId}`, { method: 'DELETE' });
      this.showToast('Event removed from calendar.', 'info');
      await this.loadEvents();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  openRegisterStudentModal: function() {
    document.getElementById('form-register-student').reset();
    document.getElementById('modal-register-student')?.classList.remove('hidden');
  },

  handleRegisterStudentSubmit: async function(e) {
    e.preventDefault();
    const payload = {
      name: document.getElementById('reg-name').value.trim(),
      roll_number: document.getElementById('reg-roll').value.trim(),
      email: document.getElementById('reg-email').value.trim(),
      phone: document.getElementById('reg-phone').value.trim(),
      department: document.getElementById('reg-dept').value,
      year_batch: document.getElementById('reg-batch').value.trim(),
      role: 'volunteer',
      status: 'active'
    };

    try {
      await this.api('/api/users', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      this.closeModals();
      this.showToast(`Volunteer ${payload.name} registered successfully!`, 'success');
      await this.loadPersonas();
      await this.loadVolunteersDirectory();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  deleteVolunteer: async function(userId, name) {
    if (!confirm(`Are you sure you want to remove ${name} from the NSS Volunteer Directory?`)) return;
    try {
      await this.api(`/api/users/${userId}`, { method: 'DELETE' });
      this.showToast(`Volunteer record deleted.`, 'info');
      await this.loadPersonas();
      await this.loadVolunteersDirectory();
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  // --------------------------------------------------------------------------
  // CERTIFICATE & TRANSCRIPT MODALS
  // --------------------------------------------------------------------------
  openCertificateModal: function() {
    if (!this.state.currentUser) return;
    this.populateCertificate(this.state.currentUser);
    document.getElementById('modal-certificate')?.classList.remove('hidden');
  },

  previewStudentCertificate: function(studentId) {
    const student = this.state.volunteers.find(v => v.id === studentId);
    if (!student) return;
    this.populateCertificate(student);
    document.getElementById('modal-certificate')?.classList.remove('hidden');
  },

  populateCertificate: function(user) {
    document.getElementById('cert-student-name').textContent = user.name;
    document.getElementById('cert-student-roll').textContent = user.roll_number;
    document.getElementById('cert-student-dept').textContent = user.department;
    document.getElementById('cert-total-hours').textContent = `${Number(user.total_approved_hours).toFixed(1)} Hours`;
    document.getElementById('cert-id-suffix').textContent = String(user.id).padStart(3, '0');
  },

  openStudentTranscript: async function(studentId) {
    try {
      const student = this.state.volunteers.find(v => v.id === studentId) || await this.api(`/api/users/${studentId}`);
      const logs = await this.api(`/api/attendance?userId=${studentId}`);
      const approvedLogs = logs.filter(l => l.status === 'approved');

      document.getElementById('trans-name').textContent = student.name;
      document.getElementById('trans-roll').textContent = student.roll_number;
      document.getElementById('trans-dept').textContent = `${student.department} (${student.year_batch})`;
      
      const pct = Math.min(100, Math.round((student.total_approved_hours / 120) * 100));
      document.getElementById('trans-hours').textContent = `${student.total_approved_hours.toFixed(1)} / 120.0 Hours (${pct}%)`;

      const tbody = document.getElementById('trans-logs-body');
      if (tbody) {
        if (!approvedLogs.length) {
          tbody.innerHTML = `<tr><td colspan="5" class="p-4 text-center text-xs text-slate-500">No verified service records yet.</td></tr>`;
        } else {
          tbody.innerHTML = approvedLogs.map(l => `
            <tr>
              <td class="px-3 py-2 font-mono text-slate-600">${l.event_date || l.submitted_at.slice(0, 10)}</td>
              <td class="px-3 py-2 font-bold text-slate-800">${this.escapeHtml(l.event_title)}</td>
              <td class="px-3 py-2 text-slate-600">${this.escapeHtml(l.event_category || 'Service')}</td>
              <td class="px-3 py-2 text-slate-600">${this.escapeHtml(l.activity_type || 'Field Volunteer')}</td>
              <td class="px-3 py-2 text-center font-bold text-emerald-700">${Number(l.hours_approved || l.hours_logged).toFixed(1)} hrs</td>
            </tr>
          `).join('');
        }
      }

      document.getElementById('modal-transcript')?.classList.remove('hidden');
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  // --------------------------------------------------------------------------
  // REAL AUTH (SIGN IN & REGISTRATION)
  // --------------------------------------------------------------------------
  openAuthModal: function(tab = 'login') {
    this.switchAuthTab(tab);
    document.getElementById('modal-auth')?.classList.remove('hidden');
  },

  switchAuthTab: function(tab) {
    const tabLogin = document.getElementById('auth-tab-login');
    const tabRegister = document.getElementById('auth-tab-register');
    const formLogin = document.getElementById('form-auth-login');
    const formRegister = document.getElementById('form-auth-register');

    if (tab === 'login') {
      tabLogin.className = 'w-1/2 py-2.5 text-center border-b-2 border-nss-navy text-nss-navy bg-white font-bold';
      tabRegister.className = 'w-1/2 py-2.5 text-center text-slate-500 hover:text-slate-800 font-bold';
      formLogin.classList.remove('hidden');
      formRegister.classList.add('hidden');
    } else {
      tabRegister.className = 'w-1/2 py-2.5 text-center border-b-2 border-emerald-700 text-emerald-800 bg-white font-bold';
      tabLogin.className = 'w-1/2 py-2.5 text-center text-slate-500 hover:text-slate-800 font-bold';
      formRegister.classList.remove('hidden');
      formLogin.classList.add('hidden');
    }
  },

  fillLogin: function(identifier, password) {
    document.getElementById('login-identifier').value = identifier;
    document.getElementById('login-password').value = password;
  },

  handleLoginSubmit: async function(e) {
    e.preventDefault();
    const identifier = document.getElementById('login-identifier').value.trim();
    const password = document.getElementById('login-password').value;

    try {
      const res = await this.api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password })
      });

      this.closeModals();
      await this.loadPersonas();
      await this.setCurrentUser(res.user.id);
      this.showToast(`Welcome, ${res.user.name}! Successfully signed in.`, 'success');
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  handleStudentSelfRegister: async function(e) {
    e.preventDefault();
    const payload = {
      name: document.getElementById('reg-auth-name').value.trim(),
      roll_number: document.getElementById('reg-auth-roll').value.trim(),
      email: document.getElementById('reg-auth-email').value.trim(),
      phone: document.getElementById('reg-auth-phone').value.trim(),
      department: document.getElementById('reg-auth-dept').value,
      year_batch: document.getElementById('reg-auth-batch').value.trim(),
      blood_group: document.getElementById('reg-auth-blood').value,
      password: document.getElementById('reg-auth-password').value
    };

    try {
      const res = await this.api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      this.closeModals();
      this.showToast(`Registration successful! Welcome to AISSMS IOIT NSS Unit, ${payload.name}!`, 'success');
      await this.loadPersonas();
      await this.setCurrentUser(res.user.id);
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  logout: function() {
    localStorage.removeItem('nss_active_user_id');
    this.showToast('You have been logged out.', 'info');
    this.openAuthModal('login');
  },

  // --------------------------------------------------------------------------
  // RESET DEMO DATA
  // --------------------------------------------------------------------------
  resetDemoData: async function() {
    if (!confirm('Reset entire NSS database back to initial demo dataset?')) return;
    try {
      await this.api('/api/reset-data', { method: 'POST' });
      this.showToast('Database reset to initial demo state!', 'success');
      await this.loadPersonas();
      const admin = this.state.personas.find(p => p.role === 'admin');
      if (admin) await this.setCurrentUser(admin.id);
    } catch (err) {
      this.showToast('Failed to reset database: ' + err.message, 'error');
    }
  },

  // --------------------------------------------------------------------------
  // UTILITIES & HELPERS
  // --------------------------------------------------------------------------
  renderStatusBadge: function(status) {
    if (status === 'approved') {
      return `<span class="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center space-x-1"><span>✓</span><span>Approved</span></span>`;
    } else if (status === 'rejected') {
      return `<span class="bg-red-100 text-red-700 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center space-x-1"><span>✕</span><span>Rejected</span></span>`;
    }
    return `<span class="bg-amber-100 text-amber-800 text-xs font-bold px-2.5 py-0.5 rounded-full inline-flex items-center space-x-1"><span>⏳</span><span>Pending Review</span></span>`;
  },

  getCategoryBadgeColor: function(cat) {
    switch (cat) {
      case 'Blood Donation': return 'bg-red-100 text-red-800';
      case 'Tree Plantation': return 'bg-emerald-100 text-emerald-800';
      case 'Cleanliness Drive': return 'bg-teal-100 text-teal-800';
      case 'Education & Literacy': return 'bg-blue-100 text-blue-800';
      case 'Health & Hygiene': return 'bg-purple-100 text-purple-800';
      case 'Disaster Relief': return 'bg-orange-100 text-orange-800';
      case 'Awareness Rally': return 'bg-indigo-100 text-indigo-800';
      default: return 'bg-slate-100 text-slate-800';
    }
  },

  escapeHtml: function(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },

  showToast: function(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `p-3.5 rounded-xl shadow-xl text-xs sm:text-sm font-semibold text-white pointer-events-auto flex items-center space-x-2 transition-all transform duration-300 translate-y-2 opacity-0 max-w-sm ${
      type === 'success' ? 'bg-emerald-600' : type === 'error' ? 'bg-red-600' : 'bg-nss-navy'
    }`;
    
    const icon = type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ';
    toast.innerHTML = `<span class="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center font-bold flex-shrink-0">${icon}</span><span>${this.escapeHtml(message)}</span>`;

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.remove('translate-y-2', 'opacity-0');
    }, 10);

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
