import express from 'express';
import db from '../db.js';

const router = express.Router();

const calculateLeaveDays = (startDate: string, endDate: string): number => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  let days = 0;
  const current = new Date(start);
  while (current <= end) {
    const day = current.getDay();
    if (day >= 1 && day <= 5) {
      days++;
    }
    current.setDate(current.getDate() + 1);
  }
  return days;
};

const getLeaveTypeLabel = (type: string): string => {
  const labels: Record<string, string> = {
    annual: '年假',
    sick: '病假',
    personal: '事假',
    compensatory: '调休'
  };
  return labels[type] || type;
};

router.get('/', (req, res) => {
  const { memberId, status, month } = req.query;
  let sql = `
    SELECT l.*, m.name as member_name, mb.name as approver_name
    FROM leave_records l
    LEFT JOIN members m ON l.member_id = m.id
    LEFT JOIN members mb ON l.approved_by = mb.id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  
  if (memberId) {
    sql += ' AND l.member_id = ?';
    params.push(memberId as string);
  }
  if (status) {
    sql += ' AND l.approval_status = ?';
    params.push(status as string);
  }
  if (month) {
    sql += ' AND strftime("%Y-%m", l.start_date) <= ? AND strftime("%Y-%m", l.end_date) >= ?';
    params.push(month as string, month as string);
  }
  
  sql += ' ORDER BY l.start_date DESC, l.created_at DESC';
  
  const records = db.prepare(sql).all(...params).map((r: any) => ({
    ...r,
    duration_hours: Number(r.duration_hours),
    leave_type_label: getLeaveTypeLabel(r.leave_type)
  }));
  
  res.json({ success: true, data: records });
});

router.get('/balances', (req, res) => {
  const { memberId } = req.query;
  const currentYear = new Date().getFullYear();
  
  let sql = `
    SELECT lb.*, m.name as member_name
    FROM member_leave_balances lb
    LEFT JOIN members m ON lb.member_id = m.id
    WHERE lb.year = ?
  `;
  const params: (string | number)[] = [currentYear];
  
  if (memberId) {
    sql += ' AND lb.member_id = ?';
    params.push(memberId as string);
  }
  
  const balances = db.prepare(sql).all(...params).map((r: any) => ({
    ...r,
    annual_leave_total: Number(r.annual_leave_total),
    annual_leave_used: Number(r.annual_leave_used),
    annual_leave_remaining: Number(r.annual_leave_total) - Number(r.annual_leave_used),
    sick_leave_total: Number(r.sick_leave_total),
    sick_leave_used: Number(r.sick_leave_used),
    sick_leave_remaining: Number(r.sick_leave_total) - Number(r.sick_leave_used),
    comp_leave_total: Number(r.comp_leave_total),
    comp_leave_used: Number(r.comp_leave_used),
    comp_leave_remaining: Number(r.comp_leave_total) - Number(r.comp_leave_used)
  }));
  
  res.json({ success: true, data: balances });
});

router.get('/monthly-leave-hours', (req, res) => {
  const { month, memberId } = req.query;
  const targetMonth = month as string;
  
  if (!targetMonth) {
    return res.status(400).json({ success: false, error: '缺少月份参数' });
  }
  
  const [y, m] = targetMonth.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const monthStart = `${y}-${String(m).padStart(2, '0')}-01`;
  const monthEnd = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  
  let memberFilter = '';
  const params: (string | number)[] = [monthStart, monthEnd, monthStart, monthEnd];
  if (memberId) {
    memberFilter = 'AND member_id = ?';
    params.push(memberId as string, memberId as string);
  }
  
  const result = db.prepare(`
    SELECT 
      COALESCE(SUM(
        CASE 
          WHEN approval_status = 'approved' AND leave_type IN ('annual', 'sick', 'personal', 'compensatory')
          THEN duration_hours 
          ELSE 0 
        END
      ), 0) as total_leave_hours
    FROM leave_records
    WHERE (
      (start_date >= ? AND start_date <= ?)
      OR (end_date >= ? AND end_date <= ?)
      OR (start_date <= ? AND end_date >= ?)
    )
    ${memberFilter}
  `).get(...params, monthStart, monthEnd) as { total_leave_hours: number };
  
  res.json({ 
    success: true, 
    data: { 
      month: targetMonth,
      total_leave_hours: Number(result.total_leave_hours) 
    } 
  });
});

router.post('/', (req, res) => {
  const { memberId, leaveType, startDate, endDate, durationHours, reason } = req.body;
  
  const duration = durationHours || calculateLeaveDays(startDate, endDate) * 8;
  
  if (duration <= 0) {
    return res.status(400).json({ success: false, error: '请假时长必须大于0' });
  }
  
  const balance = db.prepare(`
    SELECT * FROM member_leave_balances 
    WHERE member_id = ? AND year = ?
  `).get(memberId, new Date().getFullYear()) as Record<string, any> | undefined;
  
  if (balance && leaveType !== 'personal') {
    const usedField = `${leaveType}_leave_used` as keyof typeof balance;
    const totalField = `${leaveType}_leave_total` as keyof typeof balance;
    if (balance && typeof balance[usedField] === 'number' && typeof balance[totalField] === 'number') {
      const remaining = (balance[totalField] as number) - (balance[usedField] as number);
      if (duration > remaining * 8) {
        return res.status(400).json({ 
          success: false, 
          error: `${getLeaveTypeLabel(leaveType)}余额不足，剩余${remaining}天` 
        });
      }
    }
  }
  
  const info = db.prepare(`
    INSERT INTO leave_records (member_id, leave_type, start_date, end_date, duration_hours, reason)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(memberId, leaveType, startDate, endDate, duration, reason || '');
  
  const record = db.prepare(`
    SELECT l.*, m.name as member_name
    FROM leave_records l
    LEFT JOIN members m ON l.member_id = m.id
    WHERE l.id = ?
  `).get(info.lastInsertRowid) as Record<string, any>;
  
  res.json({ 
    success: true, 
    data: { 
      ...record, 
      duration_hours: Number(record.duration_hours),
      leave_type_label: getLeaveTypeLabel(record.leave_type)
    } 
  });
});

router.post('/:id/approve', (req, res) => {
  const { approvedBy } = req.body;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  
  const record = db.prepare('SELECT * FROM leave_records WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
  if (!record) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  
  db.prepare(`
    UPDATE leave_records 
    SET approval_status = 'approved', approved_by = ?, approved_at = ?
    WHERE id = ?
  `).run(approvedBy, now, req.params.id);
  
  if (record.leave_type !== 'personal') {
    const usedHours = Number(record.duration_hours);
    const usedDays = Math.round((usedHours / 8) * 10) / 10;
    const year = new Date(record.start_date).getFullYear();
    
    db.prepare(`
      UPDATE member_leave_balances 
      SET ${record.leave_type}_leave_used = ${record.leave_type}_leave_used + ?,
          updated_at = ?
      WHERE member_id = ? AND year = ?
    `).run(usedDays, now, record.member_id, year);
  }
  
  const updated = db.prepare(`
    SELECT l.*, m.name as member_name, mb.name as approver_name
    FROM leave_records l
    LEFT JOIN members m ON l.member_id = m.id
    LEFT JOIN members mb ON l.approved_by = mb.id
    WHERE l.id = ?
  `).get(req.params.id) as Record<string, any>;
  
  res.json({ 
    success: true, 
    data: { 
      ...updated, 
      duration_hours: Number(updated.duration_hours),
      leave_type_label: getLeaveTypeLabel(updated.leave_type)
    } 
  });
});

router.post('/:id/reject', (req, res) => {
  const { approvedBy } = req.body;
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);
  
  const record = db.prepare('SELECT * FROM leave_records WHERE id = ?').get(req.params.id);
  if (!record) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  
  db.prepare(`
    UPDATE leave_records 
    SET approval_status = 'rejected', approved_by = ?, approved_at = ?
    WHERE id = ?
  `).run(approvedBy, now, req.params.id);
  
  res.json({ success: true });
});

router.delete('/:id', (req, res) => {
  const record = db.prepare('SELECT * FROM leave_records WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
  if (!record) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  
  if (record.approval_status !== 'pending') {
    return res.status(400).json({ success: false, error: '只能删除待审批的记录' });
  }
  
  db.prepare('DELETE FROM leave_records WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
