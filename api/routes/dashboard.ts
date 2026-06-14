import express from 'express';
import db from '../db.js';

const router = express.Router();

const getWeekRange = () => {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  
  const fmt = (d: Date) => d.toISOString().split('T')[0];
  return { weekStart: fmt(monday), weekEnd: fmt(sunday) };
};

const getMonthRange = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const start = new Date(y, m, 1);
  const end = new Date(y, m + 1, 0);
  const fmt = (d: Date) => d.toISOString().split('T')[0];
  return { monthStart: fmt(start), monthEnd: fmt(end), month: `${y}-${String(m + 1).padStart(2, '0')}` };
};

const getToday = () => new Date().toISOString().split('T')[0];

router.get('/stats', (req, res) => {
  const { weekStart, weekEnd } = getWeekRange();
  const { monthStart, monthEnd, month } = getMonthRange();
  const today = getToday();
  
  const weekHours = db.prepare(`
    SELECT COALESCE(SUM(duration_hours), 0) as hours FROM time_entries
    WHERE entry_date >= ? AND entry_date <= ? AND end_time IS NOT NULL
  `).get(weekStart, weekEnd) as { hours: number };
  
  const monthHours = db.prepare(`
    SELECT COALESCE(SUM(duration_hours), 0) as hours FROM time_entries
    WHERE entry_date >= ? AND entry_date <= ? AND end_time IS NOT NULL
  `).get(monthStart, monthEnd) as { hours: number };
  
  const todayHours = db.prepare(`
    SELECT COALESCE(SUM(duration_hours), 0) as hours FROM time_entries
    WHERE entry_date = ? AND end_time IS NOT NULL
  `).get(today) as { hours: number };
  
  const todayEntries = db.prepare('SELECT COUNT(*) as cnt FROM time_entries WHERE entry_date = ?').get(today) as { cnt: number };
  const pendingCount = db.prepare("SELECT COUNT(*) as cnt FROM time_entries WHERE approval_status = 'pending' AND end_time IS NOT NULL").get() as { cnt: number };
  
  const overtimeStats = db.prepare(`
    SELECT 
      COALESCE(SUM(CASE WHEN approval_status = 'approved' THEN duration_hours * multiplier ELSE 0 END), 0) as effective_hours,
      COALESCE(SUM(CASE WHEN approval_status = 'pending' THEN duration_hours ELSE 0 END), 0) as pending_hours
    FROM overtime_records
    WHERE strftime("%Y-%m", overtime_date) = ?
  `).get(month) as { effective_hours: number; pending_hours: number };
  
  const pendingOvertimeCount = db.prepare("SELECT COUNT(*) as cnt FROM overtime_records WHERE approval_status = 'pending'").get() as { cnt: number };
  const pendingLeaveCount = db.prepare("SELECT COUNT(*) as cnt FROM leave_records WHERE approval_status = 'pending'").get() as { cnt: number };
  
  res.json({
    success: true,
    data: {
      weekHours: Number(weekHours.hours),
      monthHours: Number(monthHours.hours),
      todayHours: Number(todayHours.hours),
      todayEntries: todayEntries.cnt,
      pendingCount: pendingCount.cnt,
      overtimeEffectiveHours: Number(overtimeStats.effective_hours),
      overtimePendingHours: Number(overtimeStats.pending_hours),
      pendingOvertimeCount: pendingOvertimeCount.cnt,
      pendingLeaveCount: pendingLeaveCount.cnt
    }
  });
});

router.get('/project-dist', (req, res) => {
  const { weekStart, weekEnd } = getWeekRange();
  
  const data = db.prepare(`
    SELECT p.id, p.name,
      COALESCE(SUM(CASE WHEN te.end_time IS NOT NULL THEN te.duration_hours ELSE 0 END), 0) as hours
    FROM projects p
    LEFT JOIN time_entries te ON te.project_id = p.id AND te.entry_date >= ? AND te.entry_date <= ?
    GROUP BY p.id, p.name
    ORDER BY hours DESC
  `).all(weekStart, weekEnd).map((r: any) => ({
    id: r.id,
    name: r.name,
    hours: Number(r.hours)
  })).filter(r => r.hours > 0);
  
  const colors = ['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ef4444', '#ec4899'];
  const result = data.map((d, i) => ({ ...d, color: colors[i % colors.length] }));
  
  res.json({ success: true, data: result });
});

router.get('/daily-hours', (req, res) => {
  const { memberId } = req.query;
  const { weekStart, weekEnd } = getWeekRange();
  const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  
  const start = new Date(weekStart);
  const dates: { date: string; label: string }[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    dates.push({ date: d.toISOString().split('T')[0], label: weekDays[i] });
  }
  
  const memberFilter = memberId ? 'AND member_id = ?' : '';
  const params: (string | number)[] = [];
  if (memberId) params.push(memberId as string);
  
  const data = dates.map(dl => {
    const result = db.prepare(`
      SELECT COALESCE(SUM(duration_hours), 0) as hours FROM time_entries
      WHERE entry_date = ? AND end_time IS NOT NULL ${memberFilter}
    `).get(dl.date, ...params) as { hours: number };
    return {
      date: dl.date,
      label: dl.label,
      hours: Number(result.hours)
    };
  });
  
  res.json({ success: true, data });
});

router.get('/utilization', (req, res) => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const lastDay = new Date(y, m, 0).getDate();
  const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
  const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  const targetMonth = `${y}-${String(m).padStart(2, '0')}`;
  
  let workDays = 0;
  for (let d = 1; d <= lastDay; d++) {
    const day = new Date(y, m - 1, d).getDay();
    if (day >= 1 && day <= 5) workDays++;
  }
  
  const expectedHours = workDays * 8;
  
  const data = db.prepare(`
    SELECT m.id, m.name, m.role,
      COALESCE(SUM(CASE WHEN te.end_time IS NOT NULL THEN te.duration_hours ELSE 0 END), 0) as actual_hours,
      COALESCE((
        SELECT SUM(CASE WHEN l.approval_status = 'approved' THEN l.duration_hours ELSE 0 END)
        FROM leave_records l
        WHERE l.member_id = m.id
          AND (
            (l.start_date >= ? AND l.start_date <= ?)
            OR (l.end_date >= ? AND l.end_date <= ?)
            OR (l.start_date <= ? AND l.end_date >= ?)
          )
      ), 0) as leave_hours,
      COALESCE((
        SELECT SUM(CASE WHEN o.approval_status = 'approved' THEN o.duration_hours * o.multiplier ELSE 0 END)
        FROM overtime_records o
        WHERE o.member_id = m.id AND strftime("%Y-%m", o.overtime_date) = ?
      ), 0) as overtime_effective_hours
    FROM members m
    LEFT JOIN time_entries te ON te.member_id = m.id AND te.entry_date >= ? AND te.entry_date <= ?
    GROUP BY m.id, m.name, m.role
    ORDER BY actual_hours DESC
  `).all(startDate, endDate, startDate, endDate, startDate, endDate, targetMonth, startDate, endDate).map((r: any) => {
    const actual = Number(r.actual_hours);
    const leaveHours = Number(r.leave_hours);
    const overtimeEffective = Number(r.overtime_effective_hours);
    const adjustedExpected = Math.max(0, expectedHours - leaveHours);
    const totalActual = actual + overtimeEffective;
    const rate = adjustedExpected > 0 ? Math.round((totalActual / adjustedExpected * 100) * 100) / 100 : 0;
    return {
      id: r.id,
      name: r.name,
      role: r.role,
      actual_hours: totalActual,
      expected_hours: adjustedExpected,
      leave_hours: leaveHours,
      overtime_hours: overtimeEffective,
      utilization_rate: rate,
      status: rate >= 80 ? 'good' : rate >= 60 ? 'warning' : 'low'
    };
  });
  
  res.json({ success: true, data });
});

router.get('/budget-alert', (req, res) => {
  const projects = db.prepare(`
    SELECT p.id, p.name, p.client, p.budget_hours, p.hourly_rate, p.status, p.start_date, p.end_date,
      COALESCE(SUM(CASE WHEN te.end_time IS NOT NULL THEN te.duration_hours ELSE 0 END), 0) as used_hours,
      COALESCE(SUM(CASE WHEN te.end_time IS NOT NULL THEN te.duration_hours * mb.hourly_rate ELSE 0 END), 0) as used_cost
    FROM projects p
    LEFT JOIN time_entries te ON te.project_id = p.id
    LEFT JOIN members mb ON te.member_id = mb.id
    GROUP BY p.id, p.name, p.client, p.budget_hours, p.hourly_rate, p.status, p.start_date, p.end_date
  `).all().map((r: any) => {
    const used_hours = Number(r.used_hours);
    const budget_hours = Number(r.budget_hours);
    const used_cost = Number(r.used_cost);
    const budget_cost = budget_hours * Number(r.hourly_rate);
    const usage_rate = budget_hours > 0 ? Math.round((used_hours / budget_hours * 100) * 100) / 100 : 0;
    return {
      id: r.id,
      name: r.name,
      client: r.client,
      budget_hours,
      hourly_rate: Number(r.hourly_rate),
      status: r.status,
      start_date: r.start_date,
      end_date: r.end_date,
      used_hours,
      used_cost,
      budget_cost,
      remaining_budget: budget_cost - used_cost,
      usage_rate,
      is_over: used_cost > budget_cost,
      is_warning: usage_rate >= 80 && usage_rate < 100
    };
  }).filter(p => p.usage_rate >= 70 || p.is_over);
  
  res.json({ success: true, data: projects });
});

export default router;
