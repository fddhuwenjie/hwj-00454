import { useEffect, useState, useCallback } from 'react';
import StatCard from '@/components/StatCard';
import Badge from '@/components/Badge';
import { Clock, CalendarDays, Timer, TrendingUp, AlertTriangle, Users, PieChart, BarChart3, Zap, CalendarRange } from 'lucide-react';
import { PieChart as RePie, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import { useStore } from '@/store';

interface Stat {
  weekHours: number;
  monthHours: number;
  todayHours: number;
  todayEntries: number;
  pendingCount: number;
  overtimeEffectiveHours: number;
  overtimePendingHours: number;
  pendingOvertimeCount: number;
  pendingLeaveCount: number;
}

interface LeaveBalance {
  member_id: number;
  annual_leave_remaining: number;
  annual_leave_total: number;
  annual_leave_used: number;
}

interface ProjectDist { id: number; name: string; hours: number; color: string; }
interface DailyHours { date: string; label: string; hours: number; }
interface UtilMember { id: number; name: string; role: string; actual_hours: number; expected_hours: number; utilization_rate: number; status: string; }
interface BudgetAlert { id: number; name: string; client: string; budget_hours: number; used_hours: number; used_cost: number; budget_cost: number; remaining_budget: number; usage_rate: number; is_over: boolean; is_warning: boolean; }

export default function Dashboard() {
  const { currentUser } = useStore();
  const [stats, setStats] = useState<Stat | null>(null);
  const [projectDist, setProjectDist] = useState<ProjectDist[]>([]);
  const [dailyHours, setDailyHours] = useState<DailyHours[]>([]);
  const [utilization, setUtilization] = useState<UtilMember[]>([]);
  const [budgetAlerts, setBudgetAlerts] = useState<BudgetAlert[]>([]);
  const [leaveBalance, setLeaveBalance] = useState<LeaveBalance | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [s, p, d, u, b, l] = await Promise.all([
        fetch('/api/dashboard/stats').then(r => r.json()),
        fetch('/api/dashboard/project-dist').then(r => r.json()),
        fetch('/api/dashboard/daily-hours').then(r => r.json()),
        fetch('/api/dashboard/utilization').then(r => r.json()),
        fetch('/api/dashboard/budget-alert').then(r => r.json()),
        currentUser ? fetch(`/api/leaves/balances?memberId=${currentUser.id}`).then(r => r.json()) : Promise.resolve({ success: false })
      ]);
      if (s.success) setStats(s.data);
      if (p.success) setProjectDist(p.data);
      if (d.success) setDailyHours(d.data);
      if (u.success) setUtilization(u.data);
      if (b.success) setBudgetAlerts(b.data);
      if (l.success && l.data && l.data.length > 0) {
        const myBalance = l.data.find((b: LeaveBalance) => b.member_id === currentUser?.id) || l.data[0];
        setLeaveBalance(myBalance);
      }
    } catch (e) { console.error(e); }
  }, [currentUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const fmt = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">仪表盘</h1>
        <p className="text-slate-500 mt-1">团队工时与成本概览</p>
      </div>

      <div className="grid grid-cols-6 gap-5 mb-8">
        <StatCard title="本周总工时" value={stats ? `${fmt(stats.weekHours)}h` : '—'} icon={CalendarDays} color="amber" subtitle={`${stats?.todayEntries || 0} 条今日记录`} />
        <StatCard title="本月总工时" value={stats ? `${fmt(stats.monthHours)}h` : '—'} icon={Clock} color="blue" subtitle={`日均 ${stats ? fmt(stats.monthHours / 22) : 0}h`} />
        <StatCard title="今日已记录" value={stats ? `${fmt(stats.todayHours)}h` : '—'} icon={Timer} color="green" trend={stats ? Math.round((stats.todayHours / 8) * 100) : 0} subtitle="目标 8h/天" />
        <StatCard title="本月有效加班" value={stats ? `${fmt(stats.overtimeEffectiveHours)}h` : '—'} icon={Zap} color="amber" subtitle={`1.5x系数 · 待审 ${fmt(stats?.overtimePendingHours || 0)}h`} />
        <StatCard title="年假剩余" value={leaveBalance ? `${leaveBalance.annual_leave_remaining.toFixed(1)}天` : '—'} icon={CalendarRange} color="indigo" subtitle={`共 ${leaveBalance?.annual_leave_total || 0} 天 / 已用 ${leaveBalance?.annual_leave_used || 0} 天`} />
        <StatCard title="待审批记录" value={(stats?.pendingCount || 0) + (stats?.pendingOvertimeCount || 0) + (stats?.pendingLeaveCount || 0)} icon={TrendingUp} color="indigo" subtitle={`工时${stats?.pendingCount || 0} · 加班${stats?.pendingOvertimeCount || 0} · 请假${stats?.pendingLeaveCount || 0}`} />
      </div>

      <div className="grid grid-cols-3 gap-5 mb-8">
        <div className="col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <PieChart className="w-5 h-5 text-amber-500" />
              <h3 className="font-bold text-slate-900">本周项目时间分布</h3>
            </div>
          </div>
          <div className="h-72">
            {projectDist.length > 0 ? (
              <ResponsiveContainer>
                <RePie>
                  <Pie data={projectDist} dataKey="hours" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, hours }) => `${name} ${hours.toFixed(1)}h`}>
                    {projectDist.map((entry, idx) => <Cell key={idx} fill={entry.color} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => `${v.toFixed(2)}h`} />
                </RePie>
              </ResponsiveContainer>
            ) : <div className="h-full flex items-center justify-center text-slate-400">暂无数据</div>}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <div className="flex items-center gap-2 mb-5">
            <Users className="w-5 h-5 text-blue-500" />
            <h3 className="font-bold text-slate-900">团队利用率排行</h3>
          </div>
          <div className="space-y-4">
            {utilization.length === 0 && <div className="text-sm text-slate-400 py-4 text-center">暂无数据</div>}
            {utilization.map((m, idx) => {
              const barColor = m.status === 'good' ? 'bg-emerald-500' : m.status === 'warning' ? 'bg-amber-500' : 'bg-rose-500';
              return (
                <div key={m.id}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-slate-200 text-xs flex items-center justify-center font-bold text-slate-600">{idx + 1}</span>
                      <span className="text-sm font-medium text-slate-700">{m.name}</span>
                    </div>
                    <span className="text-xs text-slate-500">{fmt(m.actual_hours)}h / {m.expected_hours}h</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${barColor} rounded-full transition-all`} style={{ width: `${Math.min(m.utilization_rate, 100)}%` }} />
                  </div>
                  <div className="text-right mt-1">
                    <span className={`text-xs font-bold ${
                      m.status === 'good' ? 'text-emerald-600' : m.status === 'warning' ? 'text-amber-600' : 'text-rose-600'
                    }`}>{m.utilization_rate}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-5">
        <div className="col-span-2 bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <div className="flex items-center gap-2 mb-5">
            <BarChart3 className="w-5 h-5 text-indigo-500" />
            <h3 className="font-bold text-slate-900">个人本周每日工时</h3>
          </div>
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={dailyHours}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} unit="h" />
                <Tooltip formatter={(v: number) => `${v.toFixed(2)}h`} />
                <Legend />
                <Bar dataKey="hours" name="工时" fill="#6366f1" radius={[6, 6, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
          <div className="flex items-center gap-2 mb-5">
            <AlertTriangle className="w-5 h-5 text-rose-500" />
            <h3 className="font-bold text-slate-900">即将超预算项目</h3>
          </div>
          <div className="space-y-4 max-h-72 overflow-y-auto">
            {budgetAlerts.length === 0 && <div className="text-sm text-slate-400 py-8 text-center">暂无预警项目</div>}
            {budgetAlerts.map(p => (
              <div key={p.id} className={`p-4 rounded-xl border-2 ${p.is_over ? 'bg-rose-50 border-rose-200' : 'bg-amber-50 border-amber-200'}`}>
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="font-semibold text-slate-900 text-sm">{p.name}</div>
                    <div className="text-xs text-slate-500">{p.client}</div>
                  </div>
                  <Badge variant={p.is_over ? 'over' : 'warning'}>{p.usage_rate}%</Badge>
                </div>
                <div className="h-1.5 bg-white/60 rounded-full overflow-hidden mb-2">
                  <div className={`h-full rounded-full ${p.is_over ? 'bg-rose-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(p.usage_rate, 100)}%` }} />
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-600">预算 ¥{p.budget_cost.toFixed(0)}</span>
                  <span className={`font-semibold ${p.is_over ? 'text-rose-600' : 'text-amber-700'}`}>
                    {p.is_over ? `超 ¥${(p.used_cost - p.budget_cost).toFixed(0)}` : `剩 ¥${p.remaining_budget.toFixed(0)}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
