import express from 'express';
import db from '../db.js';

const router = express.Router();

const getOvertimeMultiplier = (): number => {
  const setting = db.prepare("SELECT value FROM system_settings WHERE key = 'overtime_multiplier'").get() as { value: string } | undefined;
  return setting ? parseFloat(setting.value) : 1.5;
};

const calculateDuration = (startTime: string, endTime: string): number => {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const startMinutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;
  const diffMinutes = endMinutes - startMinutes;
  return Math.round((diffMinutes / 60) * 100) / 100;
};

router.get('/', (req, res) => {
  const { memberId, status, month } = req.query;
  let sql = `
    SELECT o.*, m.name as member_name, mb.name as approver_name
    FROM overtime_records o
    LEFT JOIN members m ON o.member_id = m.id
    LEFT JOIN members mb ON o.approved_by = mb.id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  
  if (memberId) {
    sql += ' AND o.member_id = ?';
    params.push(memberId as string);
  }
  if (status) {
    sql += ' AND o.approval_status = ?';
    params.push(status as string);
  }
  if (month) {
    sql += ' AND strftime("%Y-%m", o.overtime_date) = ?';
    params.push(month as string);
  }
  
  sql += ' ORDER BY o.overtime_date DESC, o.created_at DESC';
  
  const records = db.prepare(sql).all(...params).map((r: any) => ({
    ...r,
    duration_hours: Number(r.duration_hours),
    multiplier: Number(r.multiplier),
    effective_hours: Number(r.duration_hours) * Number(r.multiplier)
  }));
  
  res.json({ success: true, data: records });
});

router.get('/stats', (req, res) => {
  const { memberId, month } = req.query;
  const now = new Date();
  const targetMonth = (month as string) || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  
  let memberFilter = '';
  const params: (string | number)[] = [targetMonth];
  if (memberId) {
    memberFilter = 'AND member_id = ?';
    params.push(memberId as string);
  }
  
  const result = db.prepare(`
    SELECT 
      COALESCE(SUM(CASE WHEN approval_status = 'approved' THEN duration_hours ELSE 0 END), 0) as approved_hours,
      COALESCE(SUM(CASE WHEN approval_status = 'approved' THEN duration_hours * multiplier ELSE 0 END), 0) as effective_hours,
      COALESCE(SUM(CASE WHEN approval_status = 'pending' THEN duration_hours ELSE 0 END), 0) as pending_hours,
      COUNT(*) as total_records
    FROM overtime_records
    WHERE strftime("%Y-%m", overtime_date) = ?
    ${memberFilter}
  `).get(...params) as Record<string, any>;
  
  const monthlyStats = db.prepare(`
    SELECT 
      strftime("%Y-%m", overtime_date) as month,
      COALESCE(SUM(CASE WHEN approval_status = 'approved' THEN duration_hours * multiplier ELSE 0 END), 0) as effective_hours
    FROM overtime_records
    WHERE approval_status = 'approved'
    ${memberFilter ? 'AND member_id = ?' : ''}
    GROUP BY strftime("%Y-%m", overtime_date)
    ORDER BY month DESC
    LIMIT 6
  `).all(...(memberFilter ? [memberId as string] : []));
  
  res.json({
    success: true,
    data: {
      approved_hours: Number(result.approved_hours),
      effective_hours: Number(result.effective_hours),
      pending_hours: Number(result.pending_hours),
      total_records: result.total_records,
      monthlyStats: monthlyStats.map((m: any) => ({
        month: m.month,
        effective_hours: Number(m.effective_hours)
      }))
    }
  });
});

router.post('/', (req, res) => {
  const { memberId, overtimeDate, startTime, endTime, reason } = req.body;
  
  const durationHours = calculateDuration(startTime, endTime);
  const multiplier = getOvertimeMultiplier();
  
  if (durationHours <= 0) {
    return res.status(400).json({ success: false, error: '结束时间必须晚于开始时间' });
  }
  
  const info = db.prepare(`
    INSERT INTO overtime_records (member_id, overtime_date, start_time, end_time, duration_hours, reason, multiplier)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(memberId, overtimeDate, startTime, endTime, durationHours, reason, multiplier);
  
  const record = db.prepare(`
    SELECT o.*, m.name as member_name
    FROM overtime_records o
    LEFT JOIN members m ON o.member_id = m.id
    WHERE o.id = ?
  `).get(info.lastInsertRowid) as Record<string, any>;
  
  res.json({ success: true, data: { ...record, duration_hours: Number(record.duration_hours), multiplier: Number(record.multiplier) } });
});

router.post('/:id/approve', (req, res) => {
  const { approvedBy } = req.body;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  
  const record = db.prepare('SELECT * FROM overtime_records WHERE id = ?').get(req.params.id);
  if (!record) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  
  db.prepare(`
    UPDATE overtime_records 
    SET approval_status = 'approved', approved_by = ?, approved_at = ?
    WHERE id = ?
  `).run(approvedBy, now, req.params.id);
  
  const updated = db.prepare(`
    SELECT o.*, m.name as member_name, mb.name as approver_name
    FROM overtime_records o
    LEFT JOIN members m ON o.member_id = m.id
    LEFT JOIN members mb ON o.approved_by = mb.id
    WHERE o.id = ?
  `).get(req.params.id) as Record<string, any>;
  
  res.json({ success: true, data: { ...updated, duration_hours: Number(updated.duration_hours) } });
});

router.post('/:id/reject', (req, res) => {
  const { approvedBy, comment } = req.body;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  
  const record = db.prepare('SELECT * FROM overtime_records WHERE id = ?').get(req.params.id);
  if (!record) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  
  db.prepare(`
    UPDATE overtime_records 
    SET approval_status = 'rejected', approved_by = ?, approved_at = ?
    WHERE id = ?
  `).run(approvedBy, now, req.params.id);
  
  res.json({ success: true });
});

router.delete('/:id', (req, res) => {
  const record = db.prepare('SELECT * FROM overtime_records WHERE id = ?').get(req.params.id);
  if (!record) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  
  if ((record as any).approval_status !== 'pending') {
    return res.status(400).json({ success: false, error: '只能删除待审批的记录' });
  }
  
  db.prepare('DELETE FROM overtime_records WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
