import { Notification } from '../models/index.js';

export async function notify(userIds, { type, title, body = '', link = null, data = null }) {
  const ids = [...new Set(userIds.map(String))];
  if (!ids.length) return;
  await Notification.insertMany(ids.map((userId) => ({ userId, type, title, body, link, data })));
}
