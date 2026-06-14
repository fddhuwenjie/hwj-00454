import express from 'express';
import db from '../db.js';

const router = express.Router();

router.get('/', (req, res) => {
  const entries = db.prepare(`
    SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name, m.hourly_rate,
      (te.duration_hours * m.hourly_rate) as cost
    FROM time_entries te
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.approval_status = 'pending' AND te.end_time IS NOT NULL
    ORDER BY te.entry_date DESC, te.id DESC
  `).all();
  res.json({ success: true, data: entries });
});

router.post('/:id/approve', (req, res) => {
  const { approvedBy, comment } = req.body;
  
  const entry = db.prepare('SELECT * FROM time_entries WHERE id = ?').get(req.params.id);
  if (!entry) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  
  db.prepare('UPDATE time_entries SET approval_status = ? WHERE id = ?')
    .run('approved', req.params.id);
  
  db.prepare(`
    INSERT INTO approval_logs (time_entry_id, approved_by, action, comment)
    VALUES (?, ?, 'approve', ?)
  `).run(req.params.id, approvedBy, comment || '');
  
  res.json({ success: true });
});

router.post('/:id/reject', (req, res) => {
  const { approvedBy, comment } = req.body;
  
  const entry = db.prepare('SELECT * FROM time_entries WHERE id = ?').get(req.params.id);
  if (!entry) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  
  db.prepare('UPDATE time_entries SET approval_status = ? WHERE id = ?')
    .run('rejected', req.params.id);
  
  db.prepare(`
    INSERT INTO approval_logs (time_entry_id, approved_by, action, comment)
    VALUES (?, ?, 'reject', ?)
  `).run(req.params.id, approvedBy, comment || '');
  
  res.json({ success: true });
});

router.get('/history', (req, res) => {
  const logs = db.prepare(`
    SELECT al.*, m.name as approver_name, te.entry_date, te.duration_hours,
      p.name as project_name, t.name as task_name, mb.name as member_name
    FROM approval_logs al
    LEFT JOIN members m ON al.approved_by = m.id
    LEFT JOIN time_entries te ON al.time_entry_id = te.id
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members mb ON te.member_id = mb.id
    ORDER BY al.created_at DESC
    LIMIT 100
  `).all();
  res.json({ success: true, data: logs });
});

router.get('/locks', (req, res) => {
  const locks = db.prepare(`
    SELECT ml.*, m.name as locker_name
    FROM month_locks ml
    LEFT JOIN members m ON ml.locked_by = m.id
    ORDER BY ml.month DESC
  `).all();
  res.json({ success: true, data: locks });
});

router.post('/locks', (req, res) => {
  const { month, lockedBy } = req.body;
  
  const lock = db.prepare('SELECT * FROM month_locks WHERE month = ?').get(month);
  if (lock) {
    return res.status(400).json({ success: false, error: '该月份已锁定' });
  }
  
  const info = db.prepare(`
    INSERT INTO month_locks (month, locked_by) VALUES (?, ?)
  `).run(month, lockedBy);
  
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
  const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  
  db.prepare(`
    UPDATE time_entries SET is_locked = 1, approval_status = CASE WHEN approval_status = 'pending' THEN 'approved' ELSE approval_status END
    WHERE entry_date >= ? AND entry_date <= ?
  `).run(startDate, endDate);
  
  const lockInfo = db.prepare(`
    SELECT ml.*, m.name as locker_name
    FROM month_locks ml
    LEFT JOIN members m ON ml.locked_by = m.id
    WHERE ml.id = ?
  `).get(info.lastInsertRowid);
  
  res.json({ success: true, data: lockInfo });
});

export default router;
