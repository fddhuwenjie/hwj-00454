import { useEffect, useState } from 'react';
import StatCard from '@/components/StatCard';
import Badge from '@/components/Badge';
import { Calculator, Users, ListTodo, Calendar, TrendingUp, DollarSign, AlertTriangle } from 'lucide-react';

interface MemberCost {
  id: number;
  name: string;
  hourly_rate: number;
  total_hours: number;
  total_cost: number;
}

interface TaskCost {
  id: number;
  name: string;
  status: string;
  project_name: string;
  assignee_name: string;
  total_hours: number;
  total_cost: number;
  estimated_hours: number;
}

interface DateCost {
  date: string;
  total_hours: number;
  total_cost: number;
  member_count: number;
}

interface ProjectCost {
  id: number;
  name: string;
  client: string;
  budget_hours: number;
  hourly_rate: number;
  used_hours: number;
  budget_cost: number;
  actual_cost: number;
  profit: number;
  usage_rate: number;
  over_budget: boolean;
}

type TabType = 'member' | 'task' | 'date';

export default function Costs() {
  const [activeTab, setActiveTab] = useState<TabType>('member');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [memberCosts, setMemberCosts] = useState<MemberCost[]>([]);
  const [taskCosts, setTaskCosts] = useState<TaskCost[]>([]);
  const [dateCosts, setDateCosts] = useState<DateCost[]>([]);
  const [projectCosts, setProjectCosts] = useState<ProjectCost[]>([]);

  useEffect(() => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    setStartDate(firstDay.toISOString().split('T')[0]);
    setEndDate(now.toISOString().split('T')[0]);
  }, []);

  useEffect(() => {
    if (startDate && endDate) {
      loadData();
    }
  }, [activeTab, startDate, endDate]);

  const loadData = async () => {
    try {
      if (activeTab === 'member') {
        const res = await fetch(`/api/costs/by-member?startDate=${startDate}&endDate=${endDate}`);
        const d = await res.json();
        if (d.success) setMemberCosts(d.data);
      } else if (activeTab === 'task') {
        const res = await fetch(`/api/costs/by-task?startDate=${startDate}&endDate=${endDate}`);
        const d = await res.json();
        if (d.success) setTaskCosts(d.data);
      } else if (activeTab === 'date') {
        const res = await fetch(`/api/costs/by-date?startDate=${startDate}&endDate=${endDate}`);
        const d = await res.json();
        if (d.success) setDateCosts(d.data);
      }
      loadProjectCosts();
    } catch (e) { console.error(e); }
  };

  const loadProjectCosts = async () => {
    try {
      const res = await fetch('/api/projects');
      const d = await res.json();
      if (d.success) {
        const projects = await Promise.all(
          d.data.map(async (p: { id: number }) => {
            const r = await fetch(`/api/costs/project/${p.id}`);
            const rd = await r.json();
            return rd.success ? rd.data : null;
          })
        );
        setProjectCosts(projects.filter(Boolean));
      }
    } catch (e) { console.error(e); }
  };

  const totalHours = memberCosts.reduce((s, m) => s + m.total_hours, 0);
  const totalCost = memberCosts.reduce((s, m) => s + m.total_cost, 0);
  const totalBudget = projectCosts.reduce((s, p) => s + p.budget_cost, 0);
  const totalActual = projectCosts.reduce((s, p) => s + p.actual_cost, 0);
  const totalProfit = totalBudget - totalActual;

  const taskStatusMap: Record<string, string> = {
    todo: '待开始', in_progress: '进行中', done: '已完成'
  };

  const tabs = [
    { key: 'member' as TabType, label: '按人员', icon: Users },
    { key: 'task' as TabType, label: '按任务', icon: ListTodo },
    { key: 'date' as TabType, label: '按日期', icon: Calendar },
  ];

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">成本计算</h1>
        <p className="text-slate-500 mt-1">多维度成本分析与项目利润追踪</p>
      </div>

      <div className="grid grid-cols-4 gap-5 mb-8">
        <StatCard title="期间总工时" value={`${totalHours.toFixed(2)}h`} icon={Calculator} color="amber" subtitle={`${memberCosts.length} 位成员`} />
        <StatCard title="期间总成本" value={`¥${totalCost.toFixed(0)}`} icon={DollarSign} color="blue" subtitle="人员成本合计" />
        <StatCard title="项目总预算" value={`¥${totalBudget.toFixed(0)}`} icon={TrendingUp} color="green" subtitle={`${projectCosts.length} 个项目`} />
        <StatCard
          title="预计利润"
          value={`¥${totalProfit.toFixed(0)}`}
          icon={totalProfit >= 0 ? TrendingUp : AlertTriangle}
          color={totalProfit >= 0 ? 'indigo' : 'red'}
          subtitle={totalProfit >= 0 ? '盈利中' : '已超预算'}
        />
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
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">从</span>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-slate-500">至</span>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none"
              />
            </div>
          </div>
        </div>

        {activeTab === 'member' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">排名</th>
                  <th className="text-left px-5 py-3 font-medium">成员</th>
                  <th className="text-left px-5 py-3 font-medium">时薪</th>
                  <th className="text-left px-5 py-3 font-medium">总工时</th>
                  <th className="text-left px-5 py-3 font-medium">总成本</th>
                  <th className="text-left px-5 py-3 font-medium">占比</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {memberCosts.length === 0 && (
                  <tr><td colSpan={6} className="text-center py-12 text-slate-400">暂无数据</td></tr>
                )}
                {memberCosts.map((m, idx) => {
                  const pct = totalCost > 0 ? (m.total_cost / totalCost * 100).toFixed(1) : 0;
                  return (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <span className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                          idx === 0 ? 'bg-amber-100 text-amber-700' :
                          idx === 1 ? 'bg-slate-200 text-slate-600' :
                          idx === 2 ? 'bg-orange-100 text-orange-700' :
                          'bg-slate-100 text-slate-500'
                        }`}>{idx + 1}</span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-sm font-bold">
                            {m.name.charAt(0)}
                          </div>
                          <span className="font-medium text-slate-900">{m.name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm text-slate-600">¥{m.hourly_rate}/h</td>
                      <td className="px-5 py-4 text-sm font-semibold text-slate-900">{m.total_hours.toFixed(2)}h</td>
                      <td className="px-5 py-4 text-sm font-bold text-slate-900">¥{m.total_cost.toFixed(0)}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden max-w-32">
                            <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs text-slate-500 w-12">{pct}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'task' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">任务</th>
                  <th className="text-left px-5 py-3 font-medium">所属项目</th>
                  <th className="text-left px-5 py-3 font-medium">负责人</th>
                  <th className="text-left px-5 py-3 font-medium">状态</th>
                  <th className="text-left px-5 py-3 font-medium">预估工时</th>
                  <th className="text-left px-5 py-3 font-medium">实际工时</th>
                  <th className="text-left px-5 py-3 font-medium">成本</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {taskCosts.length === 0 && (
                  <tr><td colSpan={7} className="text-center py-12 text-slate-400">暂无数据</td></tr>
                )}
                {taskCosts.map(t => {
                  const usage = t.estimated_hours > 0 ? (t.total_hours / t.estimated_hours * 100).toFixed(0) : 0;
                  const over = Number(usage) > 100;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 text-sm font-medium text-slate-900">{t.name}</td>
                      <td className="px-5 py-4 text-sm text-slate-600">{t.project_name}</td>
                      <td className="px-5 py-4 text-sm text-slate-600">{t.assignee_name}</td>
                      <td className="px-5 py-4"><Badge variant={t.status as any}>{taskStatusMap[t.status]}</Badge></td>
                      <td className="px-5 py-4 text-sm text-slate-600">{t.estimated_hours}h</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-semibold ${over ? 'text-rose-600' : 'text-slate-900'}`}>
                            {t.total_hours.toFixed(2)}h
                          </span>
                          {t.estimated_hours > 0 && (
                            <span className={`text-xs ${over ? 'text-rose-500' : 'text-slate-400'}`}>({usage}%)</span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-sm font-bold text-slate-900">¥{t.total_cost.toFixed(0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'date' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">日期</th>
                  <th className="text-left px-5 py-3 font-medium">参与人数</th>
                  <th className="text-left px-5 py-3 font-medium">总工时</th>
                  <th className="text-left px-5 py-3 font-medium">总成本</th>
                  <th className="text-left px-5 py-3 font-medium">趋势</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dateCosts.length === 0 && (
                  <tr><td colSpan={5} className="text-center py-12 text-slate-400">暂无数据</td></tr>
                )}
                {dateCosts.map(d => {
                  const maxCost = Math.max(...dateCosts.map(x => x.total_cost), 1);
                  const pct = (d.total_cost / maxCost * 100).toFixed(0);
                  return (
                    <tr key={d.date} className="hover:bg-slate-50">
                      <td className="px-5 py-4 text-sm font-medium text-slate-900">{d.date}</td>
                      <td className="px-5 py-4 text-sm text-slate-600">{d.member_count} 人</td>
                      <td className="px-5 py-4 text-sm font-semibold text-slate-900">{d.total_hours.toFixed(2)}h</td>
                      <td className="px-5 py-4 text-sm font-bold text-slate-900">¥{d.total_cost.toFixed(0)}</td>
                      <td className="px-5 py-4">
                        <div className="h-2 bg-slate-100 rounded-full overflow-hidden max-w-48">
                          <div className="h-full bg-gradient-to-r from-emerald-400 to-green-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100">
        <div className="p-5 border-b border-slate-100">
          <h3 className="font-bold text-slate-900">项目利润分析</h3>
        </div>
        <div className="p-5">
          <div className="grid grid-cols-2 gap-5">
            {projectCosts.map(p => (
              <div key={p.id} className={`p-5 rounded-2xl border-2 ${p.over_budget ? 'bg-rose-50 border-rose-200' : 'bg-white border-slate-100'}`}>
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <div className="font-bold text-slate-900">{p.name}</div>
                    <div className="text-sm text-slate-500">{p.client}</div>
                  </div>
                  {p.over_budget && <Badge variant="over">超预算</Badge>}
                </div>
                <div className="grid grid-cols-3 gap-4 mb-4">
                  <div>
                    <div className="text-xs text-slate-500 mb-1">预算成本</div>
                    <div className="text-lg font-bold text-slate-900">¥{p.budget_cost.toFixed(0)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 mb-1">实际成本</div>
                    <div className={`text-lg font-bold ${p.over_budget ? 'text-rose-600' : 'text-slate-900'}`}>
                      ¥{p.actual_cost.toFixed(0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500 mb-1">利润</div>
                    <div className={`text-lg font-bold ${p.profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {p.profit >= 0 ? '+' : ''}¥{p.profit.toFixed(0)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>工时使用率</span>
                  <span className={`font-semibold ${p.usage_rate > 100 ? 'text-rose-600' : 'text-slate-700'}`}>
                    {p.usage_rate}%
                  </span>
                </div>
                <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${p.usage_rate > 100 ? 'bg-rose-500' : 'bg-gradient-to-r from-indigo-500 to-purple-500'}`}
                    style={{ width: `${Math.min(p.usage_rate, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
