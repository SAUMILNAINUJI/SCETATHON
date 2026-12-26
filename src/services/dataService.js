import usersSeed from '../data/seed/users.json';
import zonesSeed from '../data/seed/zones.json';
import tasksSeed from '../data/seed/tasks.json';
import complaintsSeed from '../data/seed/complaints.json';
import ratingsSeed from '../data/seed/ratings.json';
import auditLogSeed from '../data/seed/auditLog.json';

const STORAGE_KEY = 'iswachh_scet_db_v1';

const DEFAULT_SCHEDULES = [
  { id: 'SCH-1', zoneId: 'Z-A-G-T1', frequency: 'Twice Daily', checklist: ['Mop floor', 'Sanitize basins', 'Refill soap & tissue'] },
  { id: 'SCH-2', zoneId: 'Z-B-G-T1', frequency: 'Twice Daily', checklist: ['Mop floor', 'Check drains', 'Disinfect urinals'] },
  { id: 'SCH-3', zoneId: 'Z-C-G-T1', frequency: 'Every 4 Hours', checklist: ['Clear waterlogging', 'Scrub floor', 'Odor treatment'] },
];

const DEFAULT_ESCALATION = {
  highMinutes: 30,
  normalMinutes: 120,
  lowMinutes: 240,
};

function getInitialData() {
  return {
    users: usersSeed,
    zones: zonesSeed,
    resourceTypes: ['Toilet', 'Classroom', 'Lab'],
    schedules: DEFAULT_SCHEDULES,
    tasks: tasksSeed,
    complaints: complaintsSeed,
    ratings: ratingsSeed,
    auditLog: auditLogSeed,
    escalationLimits: DEFAULT_ESCALATION,
  };
}

function readDB() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = getInitialData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    return { ...getInitialData(), ...parsed };
  } catch {
    const initial = getInitialData();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
    return initial;
  }
}

function writeDB(db) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function appendAudit(db, actor, role, action, target) {
  const entry = {
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    actor: actor || 'System',
    role: role || 'Admin',
    action,
    target,
    timestamp: new Date().toISOString(),
  };
  db.auditLog = [entry, ...(db.auditLog || [])];
}

export const dataService = {
  init() {
    readDB();
  },

  resetDemoData() {
    const initial = getInitialData();
    writeDB(initial);
    return initial;
  },

  getAll() {
    return readDB();
  },

  getUsers() {
    return readDB().users;
  },

  getZones() {
    return readDB().zones;
  },

  getResourceTypes() {
    return readDB().resourceTypes || ['Toilet', 'Classroom', 'Lab'];
  },

  getSchedules() {
    return readDB().schedules || [];
  },

  getTasks() {
    return readDB().tasks;
  },

  getComplaints() {
    return readDB().complaints;
  },

  getRatings() {
    return readDB().ratings;
  },

  getAuditLog() {
    return readDB().auditLog;
  },

  getEscalationLimits() {
    return readDB().escalationLimits || DEFAULT_ESCALATION;
  },

  // --- Formulas ---
  getBlockStats(blockName) {
    const db = readDB();
    const tasks = db.tasks.filter((t) => t.block === blockName);
    const completed = tasks.filter((t) => t.status === 'completed' || t.status === 'verified').length;
    const onTimePct = tasks.length ? Math.round((completed / tasks.length) * 100) : 100;

    const ratings = db.ratings.filter((r) => r.block === blockName);
    const ratingScore = ratings.length
      ? Math.round(
          (ratings.reduce((sum, r) => sum + (r.rating === 'happy' ? 100 : r.rating === 'neutral' ? 65 : 20), 0) /
            ratings.length)
        )
      : 80;

    const openComplaints = db.complaints.filter((c) => c.block === blockName && c.status === 'open').length;
    const complaintScore = Math.max(0, 100 - 20 * openComplaints);

    const score = Math.round(0.4 * onTimePct + 0.3 * ratingScore + 0.3 * complaintScore);
    const status = score >= 80 ? 'green' : score >= 50 ? 'yellow' : 'red';
    return { block: blockName, score, status, onTimePct, ratingScore, complaintScore, openComplaints, totalTasks: tasks.length, completedTasks: completed };
  },

  getContractorScores() {
    const db = readDB();
    const contractors = db.users.filter((u) => u.role === 'Contractor');
    return contractors.map((c) => {
      const blockStats = this.getBlockStats(c.block);
      const onTime = blockStats.onTimePct;
      const firstTimeApproval = c.block === 'Block A' ? 95 : c.block === 'Block B' ? 78 : 55;
      const rating = blockStats.ratingScore;
      const performance = Math.round(0.5 * onTime + 0.3 * firstTimeApproval + 0.2 * rating);
      return { ...c, onTime, firstTimeApproval, rating, performance };
    });
  },

  // --- Resources & Types ---
  addResourceType(typeName, actor) {
    const db = readDB();
    const trimmed = typeName.trim();
    if (trimmed && !db.resourceTypes.includes(trimmed)) {
      db.resourceTypes.push(trimmed);
      appendAudit(db, actor?.name, actor?.role, 'Created custom resource type', trimmed);
      writeDB(db);
    }
    return db.resourceTypes;
  },

  saveZone(zone, actor) {
    const db = readDB();
    if (zone.id) {
      db.zones = db.zones.map((z) => (z.id === zone.id ? { ...z, ...zone } : z));
      appendAudit(db, actor?.name, actor?.role, 'Updated resource', zone.name);
    } else {
      const id = `Z-${Date.now().toString().slice(-4)}`;
      const newZone = {
        ...zone,
        id,
        score: zone.score ?? 85,
        status: zone.status ?? 'green',
        qrCode: `ISWACHH-${id}`,
      };
      db.zones = [newZone, ...db.zones];
      appendAudit(db, actor?.name, actor?.role, 'Added resource', newZone.name);
    }
    writeDB(db);
    return db.zones;
  },

  deleteZone(zoneId, actor) {
    const db = readDB();
    const target = db.zones.find((z) => z.id === zoneId);
    db.zones = db.zones.filter((z) => z.id !== zoneId);
    appendAudit(db, actor?.name, actor?.role, 'Deleted resource', target?.name || zoneId);
    writeDB(db);
    return db.zones;
  },

  // --- Schedules ---
  saveSchedule(schedule, actor) {
    const db = readDB();
    const exists = db.schedules.find((s) => s.zoneId === schedule.zoneId);
    if (exists) {
      db.schedules = db.schedules.map((s) => (s.zoneId === schedule.zoneId ? { ...s, ...schedule } : s));
    } else {
      db.schedules = [{ id: `SCH-${Date.now()}`, ...schedule }, ...db.schedules];
    }
    appendAudit(db, actor?.name, actor?.role, 'Updated cleaning schedule', schedule.zoneId);
    writeDB(db);
    return db.schedules;
  },

  generateTodaysTasks(actor) {
    const db = readDB();
    const workers = db.users.filter((u) => u.role === 'Worker');
    let created = 0;
    db.schedules.forEach((sch, idx) => {
      const zone = db.zones.find((z) => z.id === sch.zoneId);
      if (!zone) return;
      const worker = workers[idx % Math.max(1, workers.length)];
      const newTask = {
        id: `TSK-${Date.now().toString().slice(-3)}-${idx}`,
        title: `${zone.name} (${sch.frequency})`,
        zoneId: zone.id,
        block: zone.block,
        assignedTo: worker?.id || '',
        status: 'pending',
        priority: zone.status === 'red' ? 'high' : 'normal',
        dueTime: '17:00',
      };
      db.tasks = [newTask, ...db.tasks];
      created += 1;
    });
    appendAudit(db, actor?.name, actor?.role, `Generated ${created} tasks from schedules`, 'All Blocks');
    writeDB(db);
    return created;
  },

  // --- Users & Import ---
  saveUser(user, actor) {
    const db = readDB();
    if (user.id) {
      db.users = db.users.map((u) => (u.id === user.id ? { ...u, ...user } : u));
      appendAudit(db, actor?.name, actor?.role, 'Updated user', user.email);
    } else {
      const newUser = { ...user, id: `U-${Date.now().toString().slice(-4)}` };
      db.users = [newUser, ...db.users];
      appendAudit(db, actor?.name, actor?.role, 'Added user', newUser.email);
    }
    writeDB(db);
    return db.users;
  },

  deleteUser(userId, actor) {
    const db = readDB();
    const target = db.users.find((u) => u.id === userId);
    db.users = db.users.filter((u) => u.id !== userId);
    appendAudit(db, actor?.name, actor?.role, 'Removed user', target?.email || userId);
    writeDB(db);
    return db.users;
  },

  importUsers(records, actor) {
    const db = readDB();
    const validRoles = ['Admin', 'Supervisor', 'Contractor', 'Worker', 'Campus'];
    const result = { added: 0, updated: 0, failed: [] };

    records.forEach((rec, index) => {
      const reasons = [];
      if (!rec.staffId || String(rec.staffId).trim() === '') reasons.push('Missing staffId');
      if (!rec.name || String(rec.name).trim() === '') reasons.push('Missing name');
      if (!rec.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rec.email)) reasons.push('Invalid email');
      if (!validRoles.includes(rec.role)) reasons.push(`Invalid role (${rec.role || 'empty'})`);

      if (reasons.length > 0) {
        result.failed.push({ row: index + 1, staffId: rec.staffId || '—', name: rec.name || '—', reasons: reasons.join(', ') });
        return;
      }

      const existingIdx = db.users.findIndex((u) => u.staffId === rec.staffId || u.id === rec.staffId);
      if (existingIdx >= 0) {
        db.users[existingIdx] = { ...db.users[existingIdx], ...rec };
        result.updated += 1;
      } else {
        db.users.push({ id: rec.staffId, ...rec });
        result.added += 1;
      }
    });

    appendAudit(
      db,
      actor?.name,
      actor?.role,
      `Imported users: ${result.added} added, ${result.updated} updated, ${result.failed.length} failed`,
      'Users'
    );
    writeDB(db);
    return result;
  },

  // --- Complaints & Escalation ---
  updateComplaintStatus(complaintId, status, actor) {
    const db = readDB();
    db.complaints = db.complaints.map((c) => (c.id === complaintId ? { ...c, status } : c));
    appendAudit(db, actor?.name, actor?.role, `Updated complaint status to ${status}`, complaintId);
    writeDB(db);
    return db.complaints;
  },

  saveEscalationLimits(limits, actor) {
    const db = readDB();
    db.escalationLimits = limits;
    appendAudit(db, actor?.name, actor?.role, 'Updated escalation SLA limits', `High: ${limits.highMinutes}m`);
    writeDB(db);
    return db.escalationLimits;
  },

  // --- Campus (Student/Faculty/Staff) ---
  addRating({ zoneId, block, rating, comment }, actor) {
    const db = readDB();
    const entry = {
      id: `RAT-${Date.now()}`,
      zoneId,
      block,
      rating,
      comment: comment || '',
      createdAt: new Date().toISOString(),
    };
    db.ratings = [entry, ...db.ratings];
    appendAudit(db, actor?.name, actor?.role, `Submitted ${rating} rating`, zoneId);
    writeDB(db);
    return entry;
  },

  findOpenDuplicate(zoneId, category) {
    const db = readDB();
    return db.complaints.find(
      (c) => c.zoneId === zoneId && c.category === category && (c.status === 'open' || c.status === 'assigned' || c.status === 'in_progress')
    );
  },

  upvoteComplaint(complaintId, actor) {
    const db = readDB();
    db.complaints = db.complaints.map((c) =>
      c.id === complaintId ? { ...c, upvotes: (c.upvotes || 1) + 1 } : c
    );
    appendAudit(db, actor?.name, actor?.role, 'Upvoted (+1) existing complaint', complaintId);
    writeDB(db);
    return db.complaints.find((c) => c.id === complaintId);
  },

  createComplaint({ title, zoneId, block, category, description, photo }, actor) {
    const db = readDB();
    const newComplaint = {
      id: `CMP-${Date.now().toString().slice(-4)}`,
      title: title || `${category} issue`,
      zoneId,
      block,
      category,
      description: description || '',
      beforePhoto: photo || '',
      afterPhoto: '',
      status: 'open',
      priority: category === 'Hazardous' || category === 'Waterlogging' ? 'high' : 'normal',
      reportedBy: actor?.name || 'Campus User',
      assignedTo: '',
      upvotes: 1,
      createdAt: new Date().toISOString(),
    };
    db.complaints = [newComplaint, ...db.complaints];
    appendAudit(db, actor?.name, actor?.role, 'Reported new complaint', `${newComplaint.id} (${zoneId})`);
    writeDB(db);
    return newComplaint;
  },

  closeOrReopenComplaint(complaintId, action, reason, actor) {
    const db = readDB();
    const nextStatus = action === 'close' ? 'closed' : 'open';
    db.complaints = db.complaints.map((c) => {
      if (c.id !== complaintId) return c;
      const rejectionCount = action === 'reopen' ? (c.rejectionCount || 0) + 1 : c.rejectionCount || 0;
      const escalatedToAdmin = rejectionCount >= 2;
      return {
        ...c,
        status: nextStatus,
        rejectionCount,
        escalatedToAdmin,
        reopenReason: action === 'reopen' ? reason : c.reopenReason,
      };
    });
    appendAudit(
      db,
      actor?.name,
      actor?.role,
      action === 'close' ? 'Confirmed fix & closed complaint' : `Reopened complaint: ${reason}`,
      complaintId
    );
    writeDB(db);
    return db.complaints;
  },

  // --- Priority Formula: 40% usage + 35% complaints + 25% delay ---
  getTaskPriorityScore(task) {
    const db = readDB();
    const zone = db.zones.find((z) => z.id === task.zoneId);
    const usage = zone?.type === 'Toilet' ? 90 : zone?.type === 'Lab' ? 70 : 60;
    const openComplaints = db.complaints.filter((c) => c.zoneId === task.zoneId && c.status === 'open').length;
    const complaintScore = Math.min(100, openComplaints * 35);
    const delayScore = task.priority === 'high' ? 90 : task.priority === 'normal' ? 50 : 20;
    return Math.round(0.4 * usage + 0.35 * complaintScore + 0.25 * delayScore);
  },

  allocateTaskToContractor(taskId, contractorId, actor) {
    const db = readDB();
    db.tasks = db.tasks.map((t) => (t.id === taskId ? { ...t, contractorId, status: 'pending' } : t));
    appendAudit(db, actor?.name, actor?.role, `Allocated task to contractor ${contractorId}`, taskId);
    writeDB(db);
    return db.tasks;
  },

  assignTaskToWorker(taskId, workerId, actor) {
    const db = readDB();
    db.tasks = db.tasks.map((t) => (t.id === taskId ? { ...t, assignedTo: workerId } : t));
    appendAudit(db, actor?.name, actor?.role, `Assigned task to worker ${workerId}`, taskId);
    writeDB(db);
    return db.tasks;
  },

  submitWorkerTask(taskId, { beforePhoto, afterPhoto, checklistDone }, actor) {
    const db = readDB();
    db.tasks = db.tasks.map((t) =>
      t.id === taskId
        ? { ...t, status: 'completed', beforePhoto, afterPhoto, checklistDone }
        : t
    );
    appendAudit(db, actor?.name, actor?.role, 'Submitted completed task with photos', taskId);
    writeDB(db);
    return db.tasks;
  },

  reviewTask(taskId, approved, reason, actor) {
    const db = readDB();
    let escalated = false;
    db.tasks = db.tasks.map((t) => {
      if (t.id !== taskId) return t;
      if (approved) {
        return { ...t, status: 'verified', rejectionReason: '' };
      }
      const rejectionCount = (t.rejectionCount || 0) + 1;
      escalated = rejectionCount >= 2;
      return {
        ...t,
        status: 'rejected',
        rejectionCount,
        rejectionReason: reason || 'Needs re-cleaning',
        escalatedToAdmin: escalated,
      };
    });
    appendAudit(
      db,
      actor?.name,
      actor?.role,
      approved
        ? 'Approved & verified task'
        : escalated
        ? `Rejected task (2nd failure — ESCALATED TO ADMIN): ${reason}`
        : `Rejected task: ${reason}`,
      taskId
    );
    writeDB(db);
    return db.tasks;
  },

  simulateTimePassing(minutes, actor) {
    const db = readDB();
    const limits = db.escalationLimits || DEFAULT_ESCALATION;
    let reminded = 0;
    let escalated = 0;

    db.complaints = db.complaints.map((c) => {
      if (c.status !== 'open' && c.status !== 'assigned') return c;
      const limit = c.priority === 'high' ? limits.highMinutes : c.priority === 'low' ? limits.lowMinutes : limits.normalMinutes;
      const elapsed = (c.simulatedElapsedMinutes || 0) + minutes;
      if (elapsed >= limit * 2 && !c.escalatedToAdmin) {
        escalated += 1;
        return { ...c, simulatedElapsedMinutes: elapsed, supervisorReminded: true, escalatedToAdmin: true };
      }
      if (elapsed >= limit && !c.supervisorReminded) {
        reminded += 1;
        return { ...c, simulatedElapsedMinutes: elapsed, supervisorReminded: true };
      }
      return { ...c, simulatedElapsedMinutes: elapsed };
    });

    if (reminded > 0) {
      appendAudit(db, actor?.name, actor?.role, `SLA Reminder sent to Supervisor for ${reminded} complaint(s)`, 'Escalation');
    }
    if (escalated > 0) {
      appendAudit(db, actor?.name, actor?.role, `SLA Breach: Escalated ${escalated} complaint(s) to Admin`, 'Escalation');
    }
    writeDB(db);
    return { reminded, escalated };
  },
};
