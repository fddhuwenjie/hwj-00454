import express from 'express';
import db from '../db.js';

const router = express.Router();

router.put('/:id', (req, res) => {
  const { name, description, assigned_to, estimated_hours, status } = req.body;
  const info = db.prepare(`
    UPDATE tasks SET name = ?, description = ?, assigned_to = ?, estimated_hours = ?, status = ?
    WHERE id = ?
  `).run(name, description || '', assigned_to, estimated_hours || 0, status, req.params.id);
  
  if (info.changes === 0) {
    return res.status(404).json({ success: false, error: '任务不存在' });
  }
  const task = db.prepare(`
    SELECT t.*, m.name as assignee_name FROM tasks t
    LEFT JOIN members m ON t.assigned_to = m.id
    WHERE t.id = ?
  `).get(req.params.id);
  res.json({ success: true, data: task });
});

router.patch('/:id/status', (req, res) => {
  const { status } = req.body;
  const info = db.prepare('UPDATE tasks SET status = ? WHERE id = ?').run(status, req.params.id);
  
  if (info.changes === 0) {
    return res.status(404).json({ success: false, error: '任务不存在' });
  }
  res.json({ success: true });
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM time_entries WHERE task_id = ?').run(req.params.id);
  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  
  if (info.changes === 0) {
    return res.status(404).json({ success: false, error: '任务不存在' });
  }
  res.json({ success: true });
});

export default router;
