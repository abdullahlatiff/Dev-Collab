import { Notification, Activity, AuditLog } from '../models/index.js';

// fire-and-forget helpers. A failed notification should never break the main action.

export async function notify(userId, data) {
  if (!userId) return;
  if (data.actor && String(data.actor) === String(userId)) return; // don't notify yourself
  try {
    await Notification.create({ user: userId, ...data });
  } catch (err) {
    console.warn('notify failed:', err.message);
  }
}

export async function logActivity(projectId, actorId, text) {
  try {
    await Activity.create({ project: projectId, actor: actorId, text });
  } catch (err) {
    console.warn('activity log failed:', err.message);
  }
}

export async function audit(adminId, action, targetType, targetId, details = '') {
  await AuditLog.create({ admin: adminId, action, targetType, targetId, details });
}
