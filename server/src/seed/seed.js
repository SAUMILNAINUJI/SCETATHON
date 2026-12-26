import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { Resource } from '../models/Resource.js';
import { Schedule } from '../models/Schedule.js';
import { Task } from '../models/Task.js';
import { Complaint } from '../models/Complaint.js';
import { Rating } from '../models/Rating.js';
import { AuditLog } from '../models/AuditLog.js';
import { Setting } from '../models/Setting.js';

async function seed() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Resource.deleteMany({}),
    Schedule.deleteMany({}),
    Task.deleteMany({}),
    Complaint.deleteMany({}),
    Rating.deleteMany({}),
    AuditLog.deleteMany({}),
    Setting.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('scet1234', 10);

  const users = await User.insertMany([
    { staffId: 'ADM-01', name: 'Dr. Rajesh Patel', email: 'admin@scet.ac.in', passwordHash, role: 'Admin', block: 'All' },
    { staffId: 'SUP-01', name: 'Meera Desai', email: 'supervisor@scet.ac.in', passwordHash, role: 'Supervisor', block: 'Block A & B' },
    { staffId: 'SUP-02', name: 'Karan Mehta', email: 'supervisor2@scet.ac.in', passwordHash, role: 'Supervisor', block: 'Block C' },
    { staffId: 'CON-01', name: 'SwachhCare Services', email: 'contractor@scet.ac.in', passwordHash, role: 'Contractor', block: 'Block A' },
    { staffId: 'CON-02', name: 'GreenCampus Facility', email: 'contractor2@scet.ac.in', passwordHash, role: 'Contractor', block: 'Block B' },
    { staffId: 'CON-03', name: 'Surat CleanTech', email: 'contractor3@scet.ac.in', passwordHash, role: 'Contractor', block: 'Block C' },
    { staffId: 'WRK-01', name: 'Ramesh Solanki', email: 'worker@scet.ac.in', passwordHash, role: 'Worker', block: 'Block A' },
    { staffId: 'CMP-01', name: 'Aarav Shah', email: 'student@scet.ac.in', passwordHash, role: 'Campus', block: 'Block A' },
  ]);
  const studentUser = users.find((u) => u.role === 'Campus');

  const resources = await Resource.insertMany([
    { code: 'Z-A-G-T1', block: 'Block A', floor: 'Ground Floor', name: 'Block A Ground Boys Toilet', type: 'Toilet', qrCode: 'ISWACHH-Z-A-G-T1' },
    { code: 'Z-B-G-T1', block: 'Block B', floor: 'Ground Floor', name: 'Block B Ground Boys Toilet', type: 'Toilet', qrCode: 'ISWACHH-Z-B-G-T1' },
    { code: 'Z-C-G-T1', block: 'Block C', floor: 'Ground Floor', name: 'Block C Ground Boys Toilet', type: 'Toilet', qrCode: 'ISWACHH-Z-C-G-T1' },
  ]);

  await Schedule.insertMany(
    resources.map((r) => ({
      resourceId: r._id,
      frequency: 'Twice Daily',
      checklist: ['Mop floor', 'Sanitize basins', 'Refill soap'],
    }))
  );

  // 7 days of past tasks for real charts
  const pastTasks = [];
  for (let d = 6; d >= 0; d--) {
    const dateStr = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
    resources.forEach((r) => {
      pastTasks.push({
        title: `${r.name} Routine`,
        resourceId: r._id,
        block: r.block,
        status: r.block === 'Block A' ? 'verified' : r.block === 'Block B' ? 'completed' : 'pending',
        priority: r.block === 'Block C' ? 'high' : 'normal',
        scheduledDate: dateStr,
      });
    });
  }
  await Task.insertMany(pastTasks);

  await Complaint.insertMany([
    { title: 'Waterlogging at entrance', resourceId: resources[2]._id, block: 'Block C', category: 'Waterlogging', status: 'open', priority: 'high', reportedBy: studentUser.name, reportedById: studentUser._id },
    { title: 'Soap dispenser empty', resourceId: resources[1]._id, block: 'Block B', category: 'Supplies', status: 'assigned', priority: 'normal', reportedBy: studentUser.name, reportedById: studentUser._id },
  ]);

  await Rating.insertMany([
    { resourceId: resources[0]._id, block: 'Block A', rating: 'happy', comment: 'Very clean' },
    { resourceId: resources[1]._id, block: 'Block B', rating: 'neutral', comment: 'Needs soap' },
    { resourceId: resources[2]._id, block: 'Block C', rating: 'sad', comment: 'Waterlogging' },
  ]);

  await Setting.create({ key: 'default' });
  await AuditLog.create({ actor: 'System', role: 'Admin', action: 'Seeded MongoDB database', target: 'All Collections' });

  console.log('Seed completed successfully');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
