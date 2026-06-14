import express from 'express';
import db from '../db.js';

const router = express.Router();

router.get('/project/:id', (req, res) => {
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id) as Record<string, any> | undefined;
  if (!project) {
    return res.status(404).json({ success: false, error: '项目不存在' });
  }
  
  const actual = db.prepare(`
    SELECT 
      COALESCE(SUM(te.duration_hours), 0) as total_hours,
      COALESCE(SUM(te.duration_hours * m.hourly_rate), 0) as total_cost
    FROM time_entries te
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.project_id = ? AND te.end_time IS NOT NULL
  `).get(req.params.id) as { total_hours: number; total_cost: number };
  
  const budget_cost = Number(project.budget_hours) * Number(project.hourly_rate);
  const actual_cost = Number(actual.total_cost);
  const profit = budget_cost - actual_cost;
  const usage_rate = Number(project.budget_hours) > 0 ? (Number(actual.total_hours) / Number(project.budget_hours) * 100) : 0;
  
  res.json({
    success: true,
    data: {
      id: project.id,
      name: project.name,
      client: project.client,
      budget_hours: Number(project.budget_hours),
      hourly_rate: Number(project.hourly_rate),
      start_date: project.start_date,
      end_date: project.end_date,
      status: project.status,
      used_hours: Number(actual.total_hours),
      budget_cost,
      actual_cost,
      profit,
      usage_rate: Math.round(usage_rate * 100) / 100,
      over_budget: actual_cost > budget_cost
    }
  });
});

router.get('/by-member', (req, res) => {
  const { startDate, endDate } = req.query;
  let dateFilter = '';
  const params: (string | number)[] = [];
  
  if (startDate) { dateFilter += ' AND te.entry_date >= ?'; params.push(startDate as string); }
  if (endDate) { dateFilter += ' AND te.entry_date <= ?'; params.push(endDate as string); }
  
  const data = db.prepare(`
    SELECT m.id, m.name, m.hourly_rate,
      COALESCE(SUM(te.duration_hours), 0) as total_hours,
      COALESCE(SUM(te.duration_hours * m.hourly_rate), 0) as total_cost
    FROM members m
    LEFT JOIN time_entries te ON te.member_id = m.id AND te.end_time IS NOT NULL ${dateFilter}
    GROUP BY m.id, m.name, m.hourly_rate
    ORDER BY total_cost DESC
  `).all(...params).map((r: any) => ({
    id: r.id,
    name: r.name,
    hourly_rate: Number(r.hourly_rate),
    total_hours: Number(r.total_hours),
    total_cost: Number(r.total_cost)
  }));
  
  res.json({ success: true, data });
});

router.get('/by-task', (req, res) => {
  const { startDate, endDate } = req.query;
  let dateFilter = '';
  const params: (string | number)[] = [];
  
  if (startDate) { dateFilter += ' AND te.entry_date >= ?'; params.push(startDate as string); }
  if (endDate) { dateFilter += ' AND te.entry_date <= ?'; params.push(endDate as string); }
  
  const data = db.prepare(`
    SELECT t.id, t.name, t.status, p.name as project_name, m.name as assignee_name,
      COALESCE(SUM(te.duration_hours), 0) as total_hours,
      COALESCE(SUM(te.duration_hours * mb.hourly_rate), 0) as total_cost,
      t.estimated_hours
    FROM tasks t
    LEFT JOIN projects p ON t.project_id = p.id
    LEFT JOIN members m ON t.assigned_to = m.id
    LEFT JOIN time_entries te ON te.task_id = t.id AND te.end_time IS NOT NULL ${dateFilter}
    LEFT JOIN members mb ON te.member_id = mb.id
    GROUP BY t.id, t.name, t.status, p.name, m.name, t.estimated_hours
    ORDER BY total_cost DESC
  `).all(...params).map((r: any) => ({
    id: r.id,
    name: r.name,
    status: r.status,
    project_name: r.project_name,
    assignee_name: r.assignee_name,
    total_hours: Number(r.total_hours),
    total_cost: Number(r.total_cost),
    estimated_hours: Number(r.estimated_hours || 0)
  }));
  
  res.json({ success: true, data });
});

router.get('/by-date', (req, res) => {
  const { startDate, endDate } = req.query;
  let dateFilter = '';
  const params: (string | number)[] = [];
  
  if (startDate) { dateFilter += ' AND te.entry_date >= ?'; params.push(startDate as string); }
  if (endDate) { dateFilter += ' AND te.entry_date <= ?'; params.push(endDate as string); }
  
  const data = db.prepare(`
    SELECT te.entry_date as date,
      COALESCE(SUM(te.duration_hours), 0) as total_hours,
      COALESCE(SUM(te.duration_hours * m.hourly_rate), 0) as total_cost,
      COUNT(DISTINCT te.member_id) as member_count
    FROM time_entries te
    LEFT JOIN members m ON te.member_id = m.id
    WHERE te.end_time IS NOT NULL ${dateFilter}
    GROUP BY te.entry_date
    ORDER BY te.entry_date DESC
  `).all(...params).map((r: any) => ({
    date: r.date,
    total_hours: Number(r.total_hours),
    total_cost: Number(r.total_cost),
    member_count: r.member_count
  }));
  
  res.json({ success: true, data });
});

export default router;
