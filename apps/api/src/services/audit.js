import { AuditLog } from '../models/index.js';

/** Best-effort audit trail: a failure to write it never breaks the user's request. */
export async function audit(req, action, { actorId = req.user?.id ?? null, targetType = null, targetId = null, meta = null } = {}) {
  try {
    await AuditLog.create({ actorId, action, targetType, targetId: targetId ? String(targetId) : null, meta, requestId: req.id ?? null });
  } catch (err) {
    req.log?.warn?.(`[audit] write failed: ${err?.name}`);
  }
}
