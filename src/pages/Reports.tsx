import { useEffect, useState } from 'react';
import StatCard from '@/components/StatCard';
import Badge from '@/components/Badge';
import { FileBarChart, Calendar, Users, Download, ChevronLeft, ChevronRight } from 'lucide-react';

type TabType = 'weekly' | 'monthly' | 'utilization';

interface WeeklyReport {
  startDate: string;
  endDate: string;
  dateLabels: { key: string; label: string; date: string }[];
  rows: { member_id: number; member_name: string; total: number; [key: string]: number | string }[];
  grandTotal: number;
}

interface MonthlyReport {
  month: string;
  startDate: string;
  endDate: string;
  projects: {
    id: number;
    name: string;
    client: string;
    budget_hours: number;
    hourly_rate: number;
    total_hours: number;
    total_cost: number;
    member_count: number;
    budget_cost: number;
  }[];
  summary: {
    total_hours: number;
    total_cost: number;
    total_budget_cost: number;
  };
}

interface UtilizationReport {
  month: string;
  workDays: number;
  expectedHoursPerPerson: number;
  members: {
    id: number;
    name: string;
    role: string;
    hourly_rate: number;
    actual_hours: number;
    expected_hours: number;
    work_days: number;
    utilization_rate: number;
    cost: number;
  }[];
  summary: {
    totalActual: number;
    totalExpected: number;
    avgUtilization: number;
    totalCost: number;
  };
}

export default function Reports() {
  const [activeTab, setActiveTab] = useState<TabType>('weekly');
  const [weeklyData, setWeeklyData] = useState<WeeklyReport | null>(null);
  const [monthlyData, setMonthlyData] = useState<MonthlyReport | null>(null);
  const [utilizationData, setUtilizationData] = useState<UtilizationReport | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);

  useEffect(() => {
    if (activeTab === 'weekly') loadWeekly();
    else if (activeTab === 'monthly') loadMonthly();
    else if (activeTab === 'utilization') loadUtilization();
  }, [activeTab, weekOffset, monthOffset]);

  const getWeekStart = (offset: number) => {
    const now = new Date();
    const day = now.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    const monday = new Date(now);
    monday.setDate(now.getDate() + diff + offset * 7);
    return monday.toISOString().split('T')[0];
  };

  const getMonthStr = (offset: number) => {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };

  const loadWeekly = async () => {
    try {
      const weekStart = getWeekStart(weekOffset);
      const res = await fetch(`/api/reports/weekly?weekStart=${weekStart}`);
      const d = await res.json();
      if (d.success) setWeeklyData(d.data);
    } catch (e) { console.error(e); }
  };

  const loadMonthly = async () => {
    try {
      const month = getMonthStr(monthOffset);
      const res = await fetch(`/api/reports/monthly?month=${month}`);
      const d = await res.json();
      if (d.success) setMonthlyData(d.data);
    } catch (e) { console.error(e); }
  };

  const loadUtilization = async () => {
    try {
      const month = getMonthStr(monthOffset);
      const res = await fetch(`/api/reports/utilization?month=${month}`);
      const d = await res.json();
      if (d.success) setUtilizationData(d.data);
    } catch (e) { console.error(e); }
  };

  const exportWeeklyCSV = () => {
    const weekStart = getWeekStart(weekOffset);
    window.open(`/api/reports/weekly-csv?weekStart=${weekStart}`, '_blank');
  };

  const tabs = [
    { key: 'weekly' as TabType, label: '周报', icon: Calendar },
    { key: 'monthly' as TabType, label: '月报', icon: Calendar },
    { key: 'utilization' as TabType, label: '利用率', icon: Users },
  ];

  const fmt = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">报表中心</h1>
        <p className="text-slate-500 mt-1">多维度工时与成本报表分析</p>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 mb-8">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {tabs.map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                    activeTab === tab.key
                      ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/20'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3">
            {(activeTab === 'weekly') && (
              <div className="flex items-center gap-2">
                <button onClick={() => setWeekOffset(weekOffset - 1)} className="p-2 rounded-lg hover:bg-slate-100">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-medium text-slate-700 min-w-40 text-center">
                  {weeklyData ? `${weeklyData.startDate} 至 ${weeklyData.endDate}` : '-'}
                </span>
                <button onClick={() => setWeekOffset(weekOffset + 1)} className="p-2 rounded-lg hover:bg-slate-100" disabled={weekOffset >= 0}>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
            {(activeTab === 'monthly' || activeTab === 'utilization') && (
              <div className="flex items-center gap-2">
                <button onClick={() => setMonthOffset(monthOffset - 1)} className="p-2 rounded-lg hover:bg-slate-100">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-medium text-slate-700 min-w-24 text-center">
                  {monthlyData?.month || utilizationData?.month || '-'}
                </span>
                <button onClick={() => setMonthOffset(monthOffset + 1)} className="p-2 rounded-lg hover:bg-slate-100" disabled={monthOffset >= 0}>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
            {activeTab === 'weekly' && (
              <button onClick={exportWeeklyCSV} className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-sm font-medium transition-all">
                <Download className="w-4 h-4" /> 导出 CSV
              </button>
            )}
          </div>
        </div>

        {activeTab === 'weekly' && weeklyData && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">成员</th>
                  {weeklyData.dateLabels.map(dl => (
                    <th key={dl.key} className="text-center px-3 py-3 font-medium">
                      {dl.label}<br /><span className="text-slate-400 normal-case">{dl.date.slice(5)}</span>
                    </th>
                  ))}
                  <th className="text-right px-5 py-3 font-medium">合计</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {weeklyData.rows.map(row => (
                  <tr key={row.member_id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold">
                          {row.member_name.charAt(0)}
                        </div>
                        <span className="font-medium text-slate-900 text-sm">{row.member_name}</span>
                      </div>
                    </td>
                    {weeklyData.dateLabels.map((dl, idx) => (
                      <td key={dl.key} className="px-3 py-4 text-center text-sm">
                        <span className={`${Number(row[`day${idx}`]) > 0 ? 'text-slate-900 font-medium' : 'text-slate-300'}`}>
                          {fmt(Number(row[`day${idx}`]))}h
                        </span>
                      </td>
                    ))}
                    <td className="px-5 py-4 text-right">
                      <span className="font-bold text-slate-900">{fmt(Number(row.total))}h</span>
                    </td>
                  </tr>
                ))}
                <tr className="bg-amber-50 font-semibold">
                  <td className="px-5 py-4 text-amber-900 font-bold">合计</td>
                  {weeklyData.dateLabels.map((dl, idx) => {
                    const dayTotal = weeklyData.rows.reduce((s, r) => s + Number(r[`day${idx}`]), 0);
                    return (
                      <td key={dl.key} className="px-3 py-4 text-center text-amber-900">
                        {fmt(dayTotal)}h
                      </td>
                    );
                  })}
                  <td className="px-5 py-4 text-right text-amber-900 font-bold">
                    {fmt(weeklyData.grandTotal)}h
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'monthly' && monthlyData && (
          <div className="p-5">
            <div className="grid grid-cols-3 gap-5 mb-6">
              <StatCard title="本月总工时" value={`${fmt(monthlyData.summary.total_hours)}h`} icon={FileBarChart} color="amber" />
              <StatCard title="本月总成本" value={`¥${monthlyData.summary.total_cost.toFixed(0)}`} icon={FileBarChart} color="blue" />
              <StatCard title="总预算成本" value={`¥${monthlyData.summary.total_budget_cost.toFixed(0)}`} icon={FileBarChart} color="green" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-5 py-3 font-medium">项目</th>
                    <th className="text-left px-5 py-3 font-medium">客户</th>
                    <th className="text-center px-5 py-3 font-medium">参与人数</th>
                    <th className="text-right px-5 py-3 font-medium">预算工时</th>
                    <th className="text-right px-5 py-3 font-medium">实际工时</th>
                    <th className="text-right px-5 py-3 font-medium">预算成本</th>
                    <th className="text-right px-5 py-3 font-medium">实际成本</th>
                    <th className="text-right px-5 py-3 font-medium">完成率</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyData.projects.map(p => {
                    const rate = p.budget_hours > 0 ? (p.total_hours / p.budget_hours * 100).toFixed(1) : 0;
                    const over = Number(rate) > 100;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="px-5 py-4 text-sm font-medium text-slate-900">{p.name}</td>
                        <td className="px-5 py-4 text-sm text-slate-600">{p.client}</td>
                        <td className="px-5 py-4 text-center text-sm text-slate-600">{p.member_count} 人</td>
                        <td className="px-5 py-4 text-right text-sm text-slate-600">{p.budget_hours}h</td>
                        <td className="px-5 py-4 text-right text-sm font-semibold text-slate-900">{fmt(p.total_hours)}h</td>
                        <td className="px-5 py-4 text-right text-sm text-slate-600">¥{p.budget_cost.toFixed(0)}</td>
                        <td className="px-5 py-4 text-right text-sm font-semibold text-slate-900">¥{p.total_cost.toFixed(0)}</td>
                        <td className="px-5 py-4 text-right">
                          <Badge variant={over ? 'over' : 'active'}>{rate}%</Badge>
                        </td>
                      </tr>
                    );
                  })}
                  {monthlyData.projects.length === 0 && (
                    <tr><td colSpan={8} className="text-center py-12 text-slate-400">暂无数据</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'utilization' && utilizationData && (
          <div className="p-5">
            <div className="grid grid-cols-4 gap-5 mb-6">
              <StatCard title="工作天数" value={`${utilizationData.workDays}天`} icon={Calendar} color="amber" subtitle="本月工作日" />
              <StatCard title="人均应工作" value={`${utilizationData.expectedHoursPerPerson}h`} icon={Users} color="blue" subtitle={`${utilizationData.workDays} × 8h`} />
              <StatCard title="平均利用率" value={`${utilizationData.summary.avgUtilization}%`} icon={FileBarChart} color="green" subtitle="团队平均" />
              <StatCard title="总人力成本" value={`¥${utilizationData.summary.totalCost.toFixed(0)}`} icon={FileBarChart} color="indigo" subtitle="本月合计" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                  <tr>
                    <th className="text-left px-5 py-3 font-medium">成员</th>
                    <th className="text-left px-5 py-3 font-medium">角色</th>
                    <th className="text-right px-5 py-3 font-medium">应工作时长</th>
                    <th className="text-right px-5 py-3 font-medium">实际工时</th>
                    <th className="text-right px-5 py-3 font-medium">利用率</th>
                    <th className="text-right px-5 py-3 font-medium">时薪</th>
                    <th className="text-right px-5 py-3 font-medium">成本</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {utilizationData.members.map(m => {
                    const status = m.utilization_rate >= 80 ? 'good' : m.utilization_rate >= 60 ? 'warning' : 'low';
                    return (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold">
                              {m.name.charAt(0)}
                            </div>
                            <span className="font-medium text-slate-900 text-sm">{m.name}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-600">
                          {m.role === 'manager' ? '项目经理' : '团队成员'}
                        </td>
                        <td className="px-5 py-4 text-right text-sm text-slate-600">{m.expected_hours}h</td>
                        <td className="px-5 py-4 text-right text-sm font-semibold text-slate-900">{fmt(m.actual_hours)}h</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2 justify-end">
                            <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  status === 'good' ? 'bg-emerald-500' : status === 'warning' ? 'bg-amber-500' : 'bg-rose-500'
                                }`}
                                style={{ width: `${Math.min(m.utilization_rate, 100)}%` }}
                              />
                            </div>
                            <span className={`text-sm font-bold w-14 text-right ${
                              status === 'good' ? 'text-emerald-600' : status === 'warning' ? 'text-amber-600' : 'text-rose-600'
                            }`}>
                              {m.utilization_rate}%
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right text-sm text-slate-600">¥{m.hourly_rate}/h</td>
                        <td className="px-5 py-4 text-right text-sm font-bold text-slate-900">¥{m.cost.toFixed(0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
