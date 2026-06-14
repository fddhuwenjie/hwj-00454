import express from 'express';
import db from '../db.js';

const router = express.Router();

router.get('/', (req, res) => {
  const projects = db.prepare(`
    SELECT p.*,
      COALESCE((SELECT SUM(duration_hours) FROM time_entries WHERE project_id = p.id), 0) as used_hours,
      COALESCE((SELECT COUNT(*) FROM tasks WHERE project_id = p.id), 0) as task_count
    FROM projects p
    ORDER BY p.id DESC
  `).all();
  res.json({ success: true, data: projects });
});

router.post('/', (req, res) => {
  const { name, client, budget_hours, hourly_rate, start_date, end_date, status } = req.body;
  const info = db.prepare(`
    INSERT INTO projects (name, client, budget_hours, hourly_rate, start_date, end_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(name, client, budget_hours, hourly_rate, start_date, end_date, status || 'active');
  
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(info.lastInsertRowid);
  res.json({ success: true, data: project });
});

router.get('/:id', (req, res) => {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
  if (!project) {
    return res.status(404).json({ success: false, error: '项目不存在' });
  }
  
  const tasks = db.prepare(`
    SELECT t.*, m.name as assignee_name,
      COALESCE((SELECT SUM(duration_hours) FROM time_entries WHERE task_id = t.id), 0) as used_hours
    FROM tasks t
    LEFT JOIN members m ON t.assigned_to = m.id
    WHERE t.project_id = ?
    ORDER BY t.id
  `).all(req.params.id);
  
  res.json({ success: true, data: { id: project.id, name: project.name, client: project.client, budget_hours: project.budget_hours, hourly_rate: project.hourly_rate, start_date: project.start_date, end_date: project.end_date, status: project.status, tasks } });
});

router.put('/:id', (req, res) => {
  const { name, client, budget_hours, hourly_rate, start_date, end_date, status } = req.body;
  const info = db.prepare(`
    UPDATE projects SET name = ?, client = ?, budget_hours = ?, hourly_rate = ?, start_date = ?, end_date = ?, status = ?
    WHERE id = ?
  `).run(name, client, budget_hours, hourly_rate, start_date, end_date, status, req.params.id);
  
  if (info.changes === 0) {
    return res.status(404).json({ success: false, error: '项目不存在' });
  }
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
  res.json({ success: true, data: project });
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM time_entries WHERE project_id = ?').run(req.params.id);
  db.prepare('DELETE FROM tasks WHERE project_id = ?').run(req.params.id);
  const info = db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id);
  
  if (info.changes === 0) {
    return res.status(404).json({ success: false, error: '项目不存在' });
  }
  res.json({ success: true });
});

router.post('/:id/tasks', (req, res) => {
  const { name, description, assigned_to, estimated_hours, status } = req.body;
  const project_id = req.params.id;
  
  const info = db.prepare(`
    INSERT INTO tasks (project_id, name, description, assigned_to, estimated_hours, status)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(project_id, name, description || '', assigned_to, estimated_hours || 0, status || 'todo');
  
  const task = db.prepare(`
    SELECT t.*, m.name as assignee_name FROM tasks t
    LEFT JOIN members m ON t.assigned_to = m.id
    WHERE t.id = ?
  `).get(info.lastInsertRowid);
  res.json({ success: true, data: task });
});

export default router;
