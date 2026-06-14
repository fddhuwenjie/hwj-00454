import express from 'express';
import db from '../db.js';

const router = express.Router();

const getWeekDates = (dateStr?: string) => {
  const base = dateStr ? new Date(dateStr) : new Date();
  const day = base.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(base);
  monday.setDate(base.getDate() + diff);
  monday.setHours(0, 0, 0, 0);
  
  const dates: string[] = [];
  const dateLabels: { key: string; label: string; date: string }[] = [];
  const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    dates.push(dateStr);
    dateLabels.push({ key: `day${i}`, label: weekDays[i], date: dateStr });
  }
  
  return { startDate: dates[0], endDate: dates[6], dates, dateLabels };
};

router.get('/weekly', (req, res) => {
  const { weekStart } = req.query as { weekStart?: string };
  const { startDate, endDate, dateLabels } = getWeekDates(weekStart);
  
  const members = db.prepare('SELECT id, name FROM members ORDER BY id').all() as { id: number; name: string }[];
  
  const rows = members.map(member => {
    const row: Record<string, number | string> = {
      member_id: member.id,
      member_name: member.name,
      total: 0
    };
    
    dateLabels.forEach((dl, idx) => {
      const result = db.prepare(`
        SELECT COALESCE(SUM(duration_hours), 0) as hours
        FROM time_entries
        WHERE member_id = ? AND entry_date = ? AND end_time IS NOT NULL
      `).get(member.id, dl.date) as { hours: number };
      const hours = Number(result.hours);
      row[`day${idx}`] = hours;
      row[`day${idx}_date`] = dl.date;
      row.total = Number(row.total) + hours;
    });
    row.total = Math.round(Number(row.total) * 100) / 100;
    return row;
  });
  
  const grandTotal = Math.round(rows.reduce((sum, r) => sum + Number(r.total), 0) * 100) / 100;
  
  res.json({
    success: true,
    data: {
      startDate,
      endDate,
      dateLabels,
      rows,
      grandTotal
    }
  });
});

router.get('/weekly-csv', (req, res) => {
  const { weekStart } = req.query as { weekStart?: string };
  const { startDate, endDate, dateLabels } = getWeekDates(weekStart);
  
  const members = db.prepare('SELECT id, name FROM members ORDER BY id').all() as { id: number; name: string }[];
  
  const headers = ['姓名', ...dateLabels.map(d => `${d.label}(${d.date})`), '合计(h)'];
  const rows: string[][] = [];
  
  members.forEach(member => {
    const row = [member.name];
    let total = 0;
    dateLabels.forEach(dl => {
      const result = db.prepare(`
        SELECT COALESCE(SUM(duration_hours), 0) as hours
        FROM time_entries
        WHERE member_id = ? AND entry_date = ? AND end_time IS NOT NULL
      `).get(member.id, dl.date) as { hours: number };
      const hours = Number(result.hours);
      row.push(hours.toString());
      total += hours;
    });
    row.push(Math.round(total * 100) / 100 + '');
    rows.push(row);
  });
  
  const totalRow = ['合计'];
  let grandTotal = 0;
  for (let i = 0; i < 7; i++) {
    let dayTotal = 0;
    rows.forEach(r => { dayTotal += Number(r[i + 1]); });
    totalRow.push(Math.round(dayTotal * 100) / 100 + '');
    grandTotal += dayTotal;
  }
  totalRow.push(Math.round(grandTotal * 100) / 100 + '');
  rows.push(totalRow);
  
  const csv = '\uFEFF' + [headers, ...rows].map(r => r.join(',')).join('\n');
  
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="weekly_${startDate}_${endDate}.csv"`);
  res.send(csv);
});

router.get('/monthly', (req, res) => {
  const { month } = req.query as { month?: string };
  const now = new Date();
  const targetMonth = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [y, m] = targetMonth.split('-').map(Number);
  const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  
  const projects = db.prepare(`
    SELECT p.id, p.name, p.client, p.budget_hours, p.hourly_rate,
      COALESCE(SUM(CASE WHEN te.end_time IS NOT NULL THEN te.duration_hours ELSE 0 END), 0) as total_hours,
      COALESCE(SUM(CASE WHEN te.end_time IS NOT NULL THEN te.duration_hours * mb.hourly_rate ELSE 0 END), 0) as total_cost,
      COUNT(DISTINCT te.member_id) as member_count
    FROM projects p
    LEFT JOIN time_entries te ON te.project_id = p.id AND te.entry_date >= ? AND te.entry_date <= ?
    LEFT JOIN members mb ON te.member_id = mb.id
    GROUP BY p.id, p.name, p.client, p.budget_hours, p.hourly_rate
    ORDER BY total_cost DESC
  `).all(startDate, endDate).map((r: any) => ({
    id: r.id,
    name: r.name,
    client: r.client,
    budget_hours: Number(r.budget_hours),
    hourly_rate: Number(r.hourly_rate),
    total_hours: Number(r.total_hours),
    total_cost: Number(r.total_cost),
    member_count: r.member_count,
    budget_cost: Number(r.budget_hours) * Number(r.hourly_rate)
  }));
  
  const summary = {
    total_hours: Math.round(projects.reduce((s, p) => s + p.total_hours, 0) * 100) / 100,
    total_cost: Math.round(projects.reduce((s, p) => s + p.total_cost, 0) * 100) / 100,
    total_budget_cost: Math.round(projects.reduce((s, p) => s + p.budget_cost, 0) * 100) / 100
  };
  
  res.json({
    success: true,
    data: {
      month: targetMonth,
      startDate,
      endDate,
      projects,
      summary
    }
  });
});

router.get('/utilization', (req, res) => {
  const { month } = req.query as { month?: string };
  const now = new Date();
  const targetMonth = month || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [y, m] = targetMonth.split('-').map(Number);
  const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDay = new Date(y, m, 0).getDate();
  const endDate = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  
  let workDays = 0;
  for (let d = 1; d <= lastDay; d++) {
    const day = new Date(y, m - 1, d).getDay();
    if (day >= 1 && day <= 5) workDays++;
  }
  
  const expectedHours = workDays * 8;
  
  const members = db.prepare(`
    SELECT m.id, m.name, m.role, m.hourly_rate,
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
    GROUP BY m.id, m.name, m.role, m.hourly_rate
    ORDER BY m.id
  `).all(startDate, endDate, startDate, endDate, startDate, endDate, targetMonth, startDate, endDate).map((r: any) => {
    const actual = Number(r.actual_hours);
    const leaveHours = Number(r.leave_hours);
    const overtimeEffective = Number(r.overtime_effective_hours);
    const adjustedExpected = Math.max(0, expectedHours - leaveHours);
    const totalActual = actual + overtimeEffective;
    const rate = adjustedExpected > 0 ? (totalActual / adjustedExpected * 100) : 0;
    return {
      id: r.id,
      name: r.name,
      role: r.role,
      hourly_rate: Number(r.hourly_rate),
      actual_hours: actual,
      overtime_effective_hours: overtimeEffective,
      total_actual_hours: totalActual,
      expected_hours: expectedHours,
      leave_hours: leaveHours,
      adjusted_expected_hours: adjustedExpected,
      work_days: workDays,
      utilization_rate: Math.round(rate * 100) / 100,
      cost: Math.round(actual * Number(r.hourly_rate) * 100) / 100
    };
  });
  
  const totalActual = Math.round(members.reduce((s, m) => s + m.actual_hours, 0) * 100) / 100;
  const totalOvertime = Math.round(members.reduce((s, m) => s + m.overtime_effective_hours, 0) * 100) / 100;
  const totalLeave = Math.round(members.reduce((s, m) => s + m.leave_hours, 0) * 100) / 100;
  const totalExpected = expectedHours * members.length;
  const totalAdjustedExpected = Math.round(members.reduce((s, m) => s + m.adjusted_expected_hours, 0) * 100) / 100;
  const avgUtilization = totalAdjustedExpected > 0 ? Math.round(((totalActual + totalOvertime) / totalAdjustedExpected * 100) * 100) / 100 : 0;
  
  res.json({
    success: true,
    data: {
      month: targetMonth,
      workDays,
      expectedHoursPerPerson: expectedHours,
      members,
      summary: {
        totalActual,
        totalOvertime,
        totalLeave,
        totalExpected,
        totalAdjustedExpected,
        avgUtilization,
        totalCost: Math.round(members.reduce((s, m) => s + m.cost, 0) * 100) / 100
      }
    }
  });
});

export default router;
