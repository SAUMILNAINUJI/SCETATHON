import cron from 'node-cron';
import { Schedule } from '../models/Schedule.js';
import { Resource } from '../models/Resource.js';
import { Task } from '../models/Task.js';
import { Complaint } from '../models/Complaint.js';
import { Notification } from '../models/Notification.js';
import { Setting } from '../models/Setting.js';

export function startCronJobs() {
  // Generate scheduled tasks daily at 06:00 AM
  cron.schedule('0 6 * * *', async () => {
    try {
      const schedules = await Schedule.find({ active: true }).lean();
      for (const sch of schedules) {
        const res = await Resource.findById(sch.resourceId).lean();
        if (!res) continue;
        await Task.create({
          title: `${res.name} (${sch.frequency})`,
          resourceId: res._id,
          block: res.block,
          status: 'pending',
          priority: 'normal',
        });
      }
      console.log(`[Cron] Generated ${schedules.length} daily tasks`);
    } catch (err) {
      console.error('[Cron] Daily task generation error:', err.message);
    }
  });

  // Check overdue complaints every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    try {
      const setting = (await Setting.findOne({ key: 'default' }).lean()) || {
        escalationLimits: { highMinutes: 30, normalMinutes: 120, lowMinutes: 240 },
      };
      const openList = await Complaint.find({ status: { $in: ['open', 'assigned'] } });
      const now = Date.now();

      for (const c of openList) {
        const limitMins =
          c.priority === 'high'
            ? setting.escalationLimits.highMinutes
            : c.priority === 'low'
            ? setting.escalationLimits.lowMinutes
            : setting.escalationLimits.normalMinutes;
        const elapsedMins = (now - new Date(c.createdAt).getTime()) / 60000;

        if (elapsedMins >= limitMins * 2 && !c.escalatedToAdmin) {
          c.escalatedToAdmin = true;
          c.supervisorReminded = true;
          await c.save();
          await Notification.create({
            targetRole: 'Admin',
            title: 'SLA Breach Escalation',
            message: `Complaint "${c.title}" in ${c.block} exceeded SLA.`,
          });
        } else if (elapsedMins >= limitMins && !c.supervisorReminded) {
          c.supervisorReminded = true;
          await c.save();
          await Notification.create({
            targetRole: 'Supervisor',
            title: 'SLA Reminder',
            message: `Complaint "${c.title}" in ${c.block} is nearing SLA.`,
          });
        }
      }
    } catch (err) {
      console.error('[Cron] Overdue check error:', err.message);
    }
  });
}
