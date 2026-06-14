import express from 'express';
import db from '../db.js';

const router = express.Router();

const isLocked = (dateStr: string): boolean => {
  const [year, month] = dateStr.split('-');
  const monthKey = `${year}-${month}`;
  const lock = db.prepare('SELECT * FROM month_locks WHERE month = ?').get(monthKey);
  return !!lock;
};

router.get('/timer', (req, res) => {
  const { memberId } = req.query;
  const timer = db.prepare(`
    SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name
    FROM time_entries te
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.member_id = ? AND te.end_time IS NULL AND te.duration_hours = 0
    ORDER BY te.id DESC LIMIT 1
  `).get(memberId);
  res.json({ success: true, data: timer || null });
});

router.post('/start', (req, res) => {
  const { projectId, taskId, memberId } = req.body;
  const now = new Date();
  const start_time = now.toISOString().replace('T', ' ').slice(0, 19);
  const entry_date = now.toISOString().split('T')[0];
  
  if (isLocked(entry_date)) {
    return res.status(400).json({ success: false, error: '该月份已锁定，无法记录工时' });
  }
  
  const info = db.prepare(`
    INSERT INTO time_entries (project_id, task_id, member_id, start_time, entry_date, approval_status, is_locked)
    VALUES (?, ?, ?, ?, ?, 'pending', 0)
  `).run(projectId, taskId, memberId, start_time, entry_date);
  
  const entry = db.prepare(`
    SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name
    FROM time_entries te
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.id = ?
  `).get(info.lastInsertRowid);
  res.json({ success: true, data: entry });
});

router.post('/:id/stop', (req, res) => {
  const now = new Date();
  const end_time = now.toISOString().replace('T', ' ').slice(0, 19);
  
  const entry = db.prepare('SELECT * FROM time_entries WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
  if (!entry) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  if (entry.is_locked) {
    return res.status(400).json({ success: false, error: '该记录已锁定' });
  }
  
  const start = new Date(entry.start_time);
  const duration = (now.getTime() - start.getTime()) / (1000 * 60 * 60);
  const duration_hours = Math.round(duration * 100) / 100;
  
  db.prepare('UPDATE time_entries SET end_time = ?, duration_hours = ? WHERE id = ?')
    .run(end_time, duration_hours, req.params.id);
  
  const result = db.prepare(`
    SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name
    FROM time_entries te
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.id = ?
  `).get(req.params.id);
  res.json({ success: true, data: result });
});

router.post('/manual', (req, res) => {
  const { projectId, taskId, memberId, date, duration, description } = req.body;
  
  if (isLocked(date)) {
    return res.status(400).json({ success: false, error: '该月份已锁定，无法记录工时' });
  }
  
  const info = db.prepare(`
    INSERT INTO time_entries (project_id, task_id, member_id, duration_hours, description, entry_date, approval_status, is_locked)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', 0)
  `).run(projectId, taskId, memberId, duration, description || '', date);
  
  const entry = db.prepare(`
    SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name
    FROM time_entries te
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.id = ?
  `).get(info.lastInsertRowid);
  res.json({ success: true, data: entry });
});

router.get('/', (req, res) => {
  const { memberId, projectId, date, startDate, endDate } = req.query;
  let sql = `
    SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name, m.hourly_rate,
      (te.duration_hours * m.hourly_rate) as cost
    FROM time_entries te
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members m ON te.member_id = m.id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  
  if (memberId) { sql += ' AND te.member_id = ?'; params.push(memberId as string); }
  if (projectId) { sql += ' AND te.project_id = ?'; params.push(projectId as string); }
  if (date) { sql += ' AND te.entry_date = ?'; params.push(date as string); }
  if (startDate) { sql += ' AND te.entry_date >= ?'; params.push(startDate as string); }
  if (endDate) { sql += ' AND te.entry_date <= ?'; params.push(endDate as string); }
  
  sql += ' ORDER BY te.entry_date DESC, te.id DESC';
  
  const entries = db.prepare(sql).all(...params);
  res.json({ success: true, data: entries });
});

router.put('/:id', (req, res) => {
  const { project_id, task_id, duration_hours, description, entry_date } = req.body;
  
  const entry = db.prepare('SELECT * FROM time_entries WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
  if (!entry) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  if (entry.is_locked || isLocked(entry.entry_date)) {
    return res.status(400).json({ success: false, error: '该记录已锁定，无法编辑' });
  }
  
  db.prepare(`
    UPDATE time_entries SET project_id = ?, task_id = ?, duration_hours = ?, description = ?, entry_date = ?, approval_status = 'pending'
    WHERE id = ?
  `).run(project_id, task_id, duration_hours, description || '', entry_date, req.params.id);
  
  const result = db.prepare(`
    SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name, m.hourly_rate,
      (te.duration_hours * m.hourly_rate) as cost
    FROM time_entries te
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.id = ?
  `).get(req.params.id);
  res.json({ success: true, data: result });
});

router.delete('/:id', (req, res) => {
  const entry = db.prepare('SELECT * FROM time_entries WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
  if (!entry) {
    return res.status(404).json({ success: false, error: '记录不存在' });
  }
  if (entry.is_locked || isLocked(entry.entry_date)) {
    return res.status(400).json({ success: false, error: '该记录已锁定，无法删除' });
  }
  
  db.prepare('DELETE FROM approval_logs WHERE time_entry_id = ?').run(req.params.id);
  db.prepare('DELETE FROM time_entries WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

export default router;
