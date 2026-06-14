import { useEffect, useState, useRef } from 'react';
import Modal from '@/components/Modal';
import Badge from '@/components/Badge';
import { Play, Square, Plus, Edit2, Trash2, Check, Clock } from 'lucide-react';
import { useStore, type TimeEntry, type Task } from '@/store';

export default function TimeTracking() {
  const { currentUser, projects, members, fetchProjects, fetchMembers } = useStore();
  const [activeTimer, setActiveTimer] = useState<TimeEntry | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [showManualModal, setShowManualModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | ''>('');
  const [projectTasks, setProjectTasks] = useState<Task[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    fetchProjects(); fetchMembers();
  }, [fetchProjects, fetchMembers]);

  useEffect(() => {
    if (currentUser) {
      loadTodayEntries();
      loadActiveTimer();
    }
  }, [currentUser, today]);

  useEffect(() => {
    if (activeTimer && activeTimer.start_time) {
      const start = new Date(activeTimer.start_time.replace(' ', 'T')).getTime();
      intervalRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - start) / 1000));
      }, 1000);
    } else {
      setElapsed(0);
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [activeTimer]);

  const loadTodayEntries = async () => {
    const res = await fetch(`/api/time-entries?date=${today}`);
    const d = await res.json();
    if (d.success) setEntries(d.data.filter((e: TimeEntry) => e.end_time !== null));
  };

  const loadActiveTimer = async () => {
    if (!currentUser) return;
    const res = await fetch(`/api/time-entries/timer?memberId=${currentUser.id}`);
    const d = await res.json();
    if (d.success && d.data) setActiveTimer(d.data);
  };

  useEffect(() => {
    if (selectedProjectId) {
      fetch(`/api/projects/${selectedProjectId}`).then(r => r.json()).then(d => {
        if (d.success) setProjectTasks(d.data.tasks || []);
      });
    } else setProjectTasks([]);
  }, [selectedProjectId]);

  const formatTime = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleStart = async () => {
    if (!currentUser || !selectedProjectId || projectTasks.length === 0) return;
    const taskId = projectTasks[0].id;
    const res = await fetch('/api/time-entries/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectId: selectedProjectId, taskId, memberId: currentUser.id })
    });
    const d = await res.json();
    if (d.success) { setActiveTimer(d.data); showToast('计时已开始'); }
  };

  const handleStop = async () => {
    if (!activeTimer) return;
    const res = await fetch(`/api/time-entries/${activeTimer.id}/stop`, { method: 'POST' });
    const d = await res.json();
    if (d.success) {
      setActiveTimer(null); setElapsed(0);
      loadTodayEntries(); fetchProjects();
      showToast(`已记录 ${d.data.duration_hours.toFixed(2)} 小时`);
    }
  };

  const handleSaveManual = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!currentUser) return;
    const fd = new FormData(e.currentTarget);
    const data = Object.fromEntries(fd.entries()) as any;
    data.memberId = currentUser.id;
    data.projectId = Number(data.projectId);
    data.taskId = Number(data.taskId);
    data.duration = Number(data.duration);

    let res;
    if (editingEntry) {
      res = await fetch(`/api/time-entries/${editingEntry.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: data.projectId, task_id: data.taskId,
          duration_hours: data.duration, description: data.description, entry_date: data.date
        })
      });
    } else {
      res = await fetch('/api/time-entries/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
    }
    if (res.ok) {
      setShowManualModal(false); setEditingEntry(null);
      loadTodayEntries(); fetchProjects();
      showToast(editingEntry ? '记录已更新' : '补录成功');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除该记录？')) return;
    const res = await fetch(`/api/time-entries/${id}`, { method: 'DELETE' });
    if (res.ok) { loadTodayEntries(); fetchProjects(); showToast('已删除'); }
  };

  const todayTotal = entries.reduce((s, e) => s + (e.duration_hours || 0), 0);
  const todayCost = entries.reduce((s, e) => s + ((e.duration_hours || 0) * (e.hourly_rate || 0)), 0);

  const openEdit = (entry: TimeEntry) => {
    setEditingEntry(entry);
    setSelectedProjectId(entry.project_id);
    setShowManualModal(true);
  };

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">工时记录</h1>
        <p className="text-slate-500 mt-1">实时计时与手动补录</p>
      </div>

      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 rounded-3xl p-8 mb-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
        <div className="relative">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-white mb-1">实时计时器</h2>
              <p className="text-slate-400 text-sm">选择项目和任务，点击开始计时</p>
            </div>
            <div className="flex items-center gap-2 text-slate-400 text-sm">
              <Clock className="w-4 h-4" /> {new Date().toLocaleDateString('zh-CN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 mb-8">
            <select value={selectedProjectId} onChange={e => setSelectedProjectId(Number(e.target.value) || '')}
              className="px-5 py-3.5 rounded-xl bg-white/10 border border-white/20 text-white focus:bg-white/15 focus:border-amber-400 outline-none backdrop-blur-sm">
              <option value="" className="text-slate-900">选择项目</option>
              {projects.map(p => <option key={p.id} value={p.id} className="text-slate-900">{p.name}</option>)}
            </select>
            <select disabled={!selectedProjectId || projectTasks.length === 0}
              className="px-5 py-3.5 rounded-xl bg-white/10 border border-white/20 text-white focus:bg-white/15 focus:border-amber-400 outline-none backdrop-blur-sm disabled:opacity-40">
              {projectTasks.length === 0 && <option className="text-slate-900">请先选择项目</option>}
              {projectTasks.map(t => <option key={t.id} value={t.id} className="text-slate-900">{t.name} · {t.assignee_name}</option>)}
            </select>
            <div className="px-5 py-3.5 rounded-xl bg-white/10 border border-white/20 text-white backdrop-blur-sm flex items-center">
              <span className="text-slate-400 mr-2">成员:</span>
              <span className="font-medium">{currentUser?.name}</span>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-baseline gap-4">
              <div className="text-7xl font-bold text-white font-mono tracking-tight tabular-nums">
                {formatTime(elapsed)}
              </div>
              {activeTimer && (
                <div className="text-slate-400">
                  <div className="text-sm">{activeTimer.project_name}</div>
                  <div className="text-xs text-amber-400">● 计时中</div>
                </div>
              )}
            </div>
            {!activeTimer ? (
              <button onClick={handleStart} disabled={!selectedProjectId || projectTasks.length === 0}
                className="flex items-center gap-3 px-8 py-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 rounded-2xl font-bold text-lg shadow-lg shadow-amber-500/30 transition-all hover:scale-105">
                <Play className="w-6 h-6 fill-current" /> 开始计时
              </button>
            ) : (
              <button onClick={handleStop}
                className="flex items-center gap-3 px-8 py-4 bg-rose-500 hover:bg-rose-400 text-white rounded-2xl font-bold text-lg shadow-lg shadow-rose-500/30 transition-all hover:scale-105 animate-pulse">
                <Square className="w-6 h-6 fill-current" /> 停止计时
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-5 mb-8">
        <div className="bg-white rounded-2xl p-5 border border-slate-100">
          <div className="text-sm text-slate-500 mb-1">今日总工时</div>
          <div className="text-2xl font-bold text-slate-900">{todayTotal.toFixed(2)}h</div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-100">
          <div className="text-sm text-slate-500 mb-1">今日总成本</div>
          <div className="text-2xl font-bold text-slate-900">¥{todayCost.toFixed(0)}</div>
        </div>
        <div className="bg-white rounded-2xl p-5 border border-slate-100">
          <div className="text-sm text-slate-500 mb-1">今日记录数</div>
          <div className="text-2xl font-bold text-slate-900">{entries.length}</div>
        </div>
        <button onClick={() => { setEditingEntry(null); setSelectedProjectId(''); setShowManualModal(true); }}
          className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl p-5 text-white hover:shadow-lg transition-all flex items-center justify-center gap-2 font-medium">
          <Plus className="w-5 h-5" /> 手动补录
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-900">今日记录</h3>
          <span className="text-sm text-slate-500">{today}</span>
        </div>
        <table className="w-full">
          <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
            <tr>
              <th className="text-left px-5 py-3 font-medium">项目</th>
              <th className="text-left px-5 py-3 font-medium">任务</th>
              <th className="text-left px-5 py-3 font-medium">成员</th>
              <th className="text-left px-5 py-3 font-medium">描述</th>
              <th className="text-left px-5 py-3 font-medium">时长</th>
              <th className="text-left px-5 py-3 font-medium">成本</th>
              <th className="text-left px-5 py-3 font-medium">状态</th>
              <th className="text-right px-5 py-3 font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.length === 0 && (
              <tr><td colSpan={8} className="text-center py-12 text-slate-400">今日暂无工时记录</td></tr>
            )}
            {entries.map(e => (
              <tr key={e.id} className="hover:bg-slate-50">
                <td className="px-5 py-4 text-sm font-medium text-slate-900">{e.project_name}</td>
                <td className="px-5 py-4 text-sm text-slate-600">{e.task_name}</td>
                <td className="px-5 py-4 text-sm text-slate-600">{e.member_name}</td>
                <td className="px-5 py-4 text-sm text-slate-600 max-w-xs truncate">{e.description || '-'}</td>
                <td className="px-5 py-4 text-sm font-semibold text-slate-900">{e.duration_hours.toFixed(2)}h</td>
                <td className="px-5 py-4 text-sm font-semibold text-slate-900">¥{((e.duration_hours || 0) * (e.hourly_rate || 0)).toFixed(0)}</td>
                <td className="px-5 py-4"><Badge variant={e.approval_status as any} /></td>
                <td className="px-5 py-4 text-right">
                  {!e.is_locked ? (
                    <div className="flex justify-end gap-1">
                      <button onClick={() => openEdit(e)} className="p-2 hover:bg-indigo-50 rounded-lg text-slate-500 hover:text-indigo-600"><Edit2 className="w-4 h-4" /></button>
                      <button onClick={() => handleDelete(e.id)} className="p-2 hover:bg-rose-50 rounded-lg text-slate-500 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  ) : <span className="text-xs text-slate-400">已锁定</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={showManualModal} onClose={() => { setShowManualModal(false); setEditingEntry(null); }}
        title={editingEntry ? '编辑工时记录' : '手动补录工时'}
        footer={
          <>
            <button onClick={() => { setShowManualModal(false); setEditingEntry(null); }} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
            <button type="submit" form="manualForm" className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium">保存</button>
          </>
        }>
        <form id="manualForm" onSubmit={handleSaveManual} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">日期</label>
              <input type="date" name="date" defaultValue={editingEntry?.entry_date || today} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">时长(小时)</label>
              <input type="number" step="0.1" min="0" max="24" name="duration" defaultValue={editingEntry?.duration_hours} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
          </div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">项目</label>
            <select name="projectId" value={editingEntry?.project_id || selectedProjectId} required
              onChange={e => setSelectedProjectId(Number(e.target.value) || '')}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none">
              <option value="">选择项目</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">任务</label>
            <select name="taskId" defaultValue={editingEntry?.task_id} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none">
              <option value="">选择任务</option>
              {projectTasks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select></div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">工作描述</label>
            <textarea name="description" defaultValue={editingEntry?.description} rows={3} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none resize-none" placeholder="简要描述本次工作内容..." /></div>
          {!editingEntry && currentUser && (
            <div className="text-sm text-slate-500 bg-slate-50 rounded-xl p-3">
              当前用户: <span className="font-medium text-slate-700">{currentUser.name}</span> · 时薪: ¥{currentUser.hourly_rate}/h
            </div>
          )}
        </form>
      </Modal>

      {toast && <div className="fixed bottom-8 right-8 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 z-50">
        <Check className="w-5 h-5 text-emerald-400" /> {toast}
      </div>}
    </div>
  );
}
