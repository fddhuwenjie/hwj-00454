import { LayoutDashboard, FolderKanban, Clock, Calculator, FileBarChart, CheckSquare, Users, CalendarDays, FileText } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useStore } from '@/store';
import { useEffect, useState } from 'react';

const navItems = [
  { path: '/', label: '仪表盘', icon: LayoutDashboard },
  { path: '/projects', label: '项目管理', icon: FolderKanban },
  { path: '/time-tracking', label: '工时记录', icon: Clock },
  { path: '/leave-overtime', label: '加班请假', icon: CalendarDays },
  { path: '/billing', label: '账单管理', icon: FileText },
  { path: '/costs', label: '成本计算', icon: Calculator },
  { path: '/reports', label: '报表中心', icon: FileBarChart },
  { path: '/approvals', label: '导出与审批', icon: CheckSquare },
];

export default function Layout() {
  const { fetchMembers, fetchProjects, currentUser, setCurrentUser, members } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetchMembers();
    fetchProjects();
  }, [fetchMembers, fetchProjects]);

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <aside className="w-64 bg-slate-900 text-white flex flex-col fixed h-full z-20">
        <div className="p-5 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center">
              <Clock className="w-6 h-6 text-slate-900" />
            </div>
            <div>
              <h1 className="font-bold text-lg">工时追踪</h1>
              <p className="text-xs text-slate-400">Time Tracker Pro</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map(item => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-all ${
                    isActive
                      ? 'bg-amber-500 text-slate-900 font-semibold shadow-lg shadow-amber-500/20'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-700">
          <div className="relative">
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-sm font-bold">
                {currentUser?.name?.charAt(0) || 'U'}
              </div>
              <div className="flex-1 text-left">
                <div className="text-sm font-medium">{currentUser?.name || '用户'}</div>
                <div className="text-xs text-slate-400">
                  {currentUser?.role === 'manager' ? '项目经理' : '团队成员'} · ¥{currentUser?.hourly_rate}/h
                </div>
              </div>
            </button>
            {menuOpen && (
              <div className="absolute bottom-full left-0 right-0 mb-2 bg-slate-800 rounded-lg shadow-xl border border-slate-700 overflow-hidden">
                <div className="p-2 border-b border-slate-700 flex items-center gap-2 px-3">
                  <Users className="w-4 h-4 text-slate-400" />
                  <span className="text-xs text-slate-400">切换身份</span>
                </div>
                {members.map(m => (
                  <button
                    key={m.id}
                    onClick={() => {
                      setCurrentUser(m);
                      setMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm hover:bg-slate-700 transition-colors ${
                      currentUser?.id === m.id ? 'bg-slate-700' : ''
                    }`}
                  >
                    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-xs font-bold">
                      {m.name.charAt(0)}
                    </div>
                    <span className="flex-1 text-left">{m.name}</span>
                    <span className="text-xs text-slate-400">¥{m.hourly_rate}/h</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>

      <main className="flex-1 ml-64">
        <Outlet />
      </main>
    </div>
  );
}
