import express from 'express';
import db from '../db.js';

const router = express.Router();

const isLocked = (dateStr: string): boolean => {
  const [year, month] = dateStr.split('-');
  const monthKey = `${year}-${month}`;
  const lock = db.prepare('SELECT * FROM month_locks WHERE month = ?').get(monthKey);
  return !!lock;
};

router.get('/', (req, res) => {
  const { memberId } = req.query;
  let sql = `
    SELECT tt.*, p.name as project_name, t.name as task_name
    FROM time_templates tt
    LEFT JOIN projects p ON tt.project_id = p.id
    LEFT JOIN tasks t ON tt.task_id = t.id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  
  if (memberId) {
    sql += ' AND tt.member_id = ?';
    params.push(memberId as string);
  }
  
  sql += ' ORDER BY tt.is_favorite DESC, tt.created_at DESC';
  
  const templates = db.prepare(sql).all(...params);
  res.json({ success: true, data: templates });
});

router.post('/', (req, res) => {
  const { memberId, name, projectId, taskId, description, durationHours, isFavorite } = req.body;
  
  const info = db.prepare(`
    INSERT INTO time_templates (member_id, name, project_id, task_id, description, duration_hours, is_favorite)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(memberId, name, projectId, taskId, description || '', durationHours, isFavorite ? 1 : 0);
  
  const template = db.prepare(`
    SELECT tt.*, p.name as project_name, t.name as task_name
    FROM time_templates tt
    LEFT JOIN projects p ON tt.project_id = p.id
    LEFT JOIN tasks t ON tt.task_id = t.id
    WHERE tt.id = ?
  `).get(info.lastInsertRowid);
  
  res.json({ success: true, data: template });
});

router.put('/:id', (req, res) => {
  const { name, projectId, taskId, description, durationHours, isFavorite } = req.body;
  
  db.prepare(`
    UPDATE time_templates SET name = ?, project_id = ?, task_id = ?, description = ?, duration_hours = ?, is_favorite = ?
    WHERE id = ?
  `).run(name, projectId, taskId, description || '', durationHours, isFavorite ? 1 : 0, req.params.id);
  
  const template = db.prepare(`
    SELECT tt.*, p.name as project_name, t.name as task_name
    FROM time_templates tt
    LEFT JOIN projects p ON tt.project_id = p.id
    LEFT JOIN tasks t ON tt.task_id = t.id
    WHERE tt.id = ?
  `).get(req.params.id);
  
  res.json({ success: true, data: template });
});

router.delete('/:id', (req, res) => {
  db.prepare('DELETE FROM time_templates WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.post('/apply', (req, res) => {
  const { templateId, memberId, date } = req.body;
  
  const template = db.prepare('SELECT * FROM time_templates WHERE id = ?').get(templateId) as Record<string, any> | undefined;
  if (!template) {
    return res.status(404).json({ success: false, error: '模板不存在' });
  }
  
  if (isLocked(date)) {
    return res.status(400).json({ success: false, error: '该月份已锁定，无法记录工时' });
  }
  
  const info = db.prepare(`
    INSERT INTO time_entries (project_id, task_id, member_id, duration_hours, description, entry_date, approval_status, is_locked)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', 0)
  `).run(template.project_id, template.task_id, memberId, template.duration_hours, template.description || '', date);
  
  const entry = db.prepare(`
    SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name, m.hourly_rate,
      (te.duration_hours * m.hourly_rate) as cost
    FROM time_entries te
    LEFT JOIN projects p ON te.project_id = p.id
    LEFT JOIN tasks t ON te.task_id = t.id
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.id = ?
  `).get(info.lastInsertRowid);
  
  res.json({ success: true, data: entry });
});

router.post('/batch-create', (req, res) => {
  const { templateId, memberId, weekStart } = req.body;
  
  const template = db.prepare('SELECT * FROM time_templates WHERE id = ?').get(templateId) as Record<string, any> | undefined;
  if (!template) {
    return res.status(404).json({ success: false, error: '模板不存在' });
  }
  
  const startDate = new Date(weekStart);
  const entries: Record<string, any>[] = [];
  const insertEntry = db.prepare(`
    INSERT INTO time_entries (project_id, task_id, member_id, duration_hours, description, entry_date, approval_status, is_locked)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', 0)
  `);
  
  for (let i = 0; i < 5; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    
    if (!isLocked(dateStr)) {
      const info = insertEntry.run(
        template.project_id,
        template.task_id,
        memberId,
        template.duration_hours,
        template.description || '',
        dateStr
      );
      
      const entry = db.prepare(`
        SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name
        FROM time_entries te
        LEFT JOIN projects p ON te.project_id = p.id
        LEFT JOIN tasks t ON te.task_id = t.id
        LEFT JOIN members m ON te.member_id = m.id
        WHERE te.id = ?
      `).get(info.lastInsertRowid);
      entries.push(entry);
    }
  }
  
  res.json({ success: true, data: entries, count: entries.length });
});

router.post('/copy-yesterday', (req, res) => {
  const { memberId } = req.body;
  
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split('T')[0];
  const todayStr = today.toISOString().split('T')[0];
  
  if (isLocked(todayStr)) {
    return res.status(400).json({ success: false, error: '该月份已锁定，无法记录工时' });
  }
  
  const yesterdayEntries = db.prepare(`
    SELECT * FROM time_entries
    WHERE member_id = ? AND entry_date = ? AND end_time IS NOT NULL
  `).all(memberId, yesterdayStr) as Record<string, any>[];
  
  if (yesterdayEntries.length === 0) {
    return res.json({ success: true, data: [], count: 0, message: '昨天没有工时记录' });
  }
  
  const insertEntry = db.prepare(`
    INSERT INTO time_entries (project_id, task_id, member_id, duration_hours, description, entry_date, approval_status, is_locked)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', 0)
  `);
  
  const entries: Record<string, any>[] = [];
  for (const e of yesterdayEntries) {
    const info = insertEntry.run(
      e.project_id,
      e.task_id,
      memberId,
      0,
      e.description || '',
      todayStr
    );
    
    const entry = db.prepare(`
      SELECT te.*, p.name as project_name, t.name as task_name, m.name as member_name
      FROM time_entries te
      LEFT JOIN projects p ON te.project_id = p.id
      LEFT JOIN tasks t ON te.task_id = t.id
      LEFT JOIN members m ON te.member_id = m.id
      WHERE te.id = ?
    `).get(info.lastInsertRowid);
    entries.push(entry);
  }
  
  res.json({ success: true, data: entries, count: entries.length });
});

export default router;
