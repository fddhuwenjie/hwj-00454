import { useEffect, useState } from 'react';
import Modal from '@/components/Modal';
import Badge from '@/components/Badge';
import { Plus, Edit2, Trash2, FolderKanban, Clock, Users, ChevronRight, X, Check } from 'lucide-react';
import { useStore, type Project, type Task } from '@/store';

export default function Projects() {
  const { projects, members, fetchProjects, fetchMembers } = useStore();
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectedProject, setSelectedProject] = useState<(Project & { tasks: Task[] }) | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => { fetchProjects(); fetchMembers(); }, [fetchProjects, fetchMembers]);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

  const projectStatusMap: Record<string, string> = { active: '进行中', completed: '已完成', archived: '已归档' };

  const handleSaveProject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = Object.fromEntries(fd.entries()) as any;
    const url = editingProject ? `/api/projects/${editingProject.id}` : '/api/projects';
    const method = editingProject ? 'PUT' : 'POST';
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (res.ok) {
      setShowProjectModal(false); setEditingProject(null);
      fetchProjects();
      showToast(editingProject ? '项目已更新' : '项目已创建');
    }
  };

  const handleDeleteProject = async (id: number) => {
    if (!confirm('确定删除该项目及其所有任务和记录？')) return;
    const res = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
    if (res.ok) { fetchProjects(); showToast('项目已删除'); }
  };

  const openProjectDetail = async (p: Project) => {
    const res = await fetch(`/api/projects/${p.id}`);
    const data = await res.json();
    if (data.success) setSelectedProject(data.data);
  };

  const handleSaveTask = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const data = Object.fromEntries(fd.entries()) as any;
    data.assigned_to = Number(data.assigned_to);
    data.estimated_hours = Number(data.estimated_hours) || 0;
    let url, method;
    if (editingTask) {
      url = `/api/tasks/${editingTask.id}`; method = 'PUT';
    } else {
      url = `/api/projects/${selectedProject?.id}/tasks`; method = 'POST';
    }
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (res.ok) {
      setShowTaskModal(false); setEditingTask(null);
      if (selectedProject) openProjectDetail(selectedProject);
      fetchProjects();
      showToast(editingTask ? '任务已更新' : '任务已创建');
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    if (!confirm('确定删除该任务？')) return;
    const res = await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
    if (res.ok && selectedProject) { openProjectDetail(selectedProject); fetchProjects(); showToast('任务已删除'); }
  };

  const handleTaskStatusChange = async (task: Task, status: string) => {
    const res = await fetch(`/api/tasks/${task.id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
    if (res.ok && selectedProject) openProjectDetail(selectedProject);
  };

  const taskColumns = [
    { key: 'todo', title: '待开始', color: 'border-slate-300 bg-slate-50' },
    { key: 'in_progress', title: '进行中', color: 'border-blue-300 bg-blue-50' },
    { key: 'done', title: '已完成', color: 'border-emerald-300 bg-emerald-50' }
  ];

  if (selectedProject) {
    const grouped = taskColumns.map(col => ({
      ...col,
      tasks: (selectedProject.tasks || []).filter(t => t.status === col.key)
    }));

    return (
      <div className="p-8">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <button onClick={() => setSelectedProject(null)} className="w-10 h-10 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 flex items-center justify-center">
              <ChevronRight className="w-5 h-5 rotate-180" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{selectedProject.name}</h1>
              <p className="text-slate-500">{selectedProject.client} · {selectedProject.start_date} 至 {selectedProject.end_date}</p>
            </div>
            <Badge variant={selectedProject.status as any}>{projectStatusMap[selectedProject.status]}</Badge>
          </div>
          <button onClick={() => setShowTaskModal(true)} className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium shadow-lg shadow-amber-500/20 transition-all">
            <Plus className="w-5 h-5" /> 新建任务
          </button>
        </div>

        <div className="grid grid-cols-4 gap-5 mb-8">
          <div className="bg-white rounded-2xl p-5 border border-slate-100">
            <div className="text-sm text-slate-500 mb-1">预算工时</div>
            <div className="text-2xl font-bold text-slate-900">{selectedProject.budget_hours}h</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-100">
            <div className="text-sm text-slate-500 mb-1">已用工时</div>
            <div className="text-2xl font-bold text-slate-900">{(selectedProject as any).used_hours || 0}h</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-100">
            <div className="text-sm text-slate-500 mb-1">任务数量</div>
            <div className="text-2xl font-bold text-slate-900">{selectedProject.tasks?.length || 0}</div>
          </div>
          <div className="bg-white rounded-2xl p-5 border border-slate-100">
            <div className="text-sm text-slate-500 mb-1">时薪标准</div>
            <div className="text-2xl font-bold text-slate-900">¥{selectedProject.hourly_rate}/h</div>
          </div>
        </div>

        <h3 className="font-bold text-slate-900 mb-4 text-lg">任务看板</h3>
        <div className="grid grid-cols-3 gap-5">
          {grouped.map(col => (
            <div key={col.key} className={`rounded-2xl border-2 ${col.color} p-4 min-h-[400px]`}>
              <div className="flex items-center justify-between mb-4 px-1">
                <h4 className="font-semibold text-slate-800">{col.title}</h4>
                <span className="w-6 h-6 rounded-full bg-white text-sm font-bold text-slate-600 flex items-center justify-center">{col.tasks.length}</span>
              </div>
              <div className="space-y-3">
                {col.tasks.length === 0 && <div className="text-sm text-slate-400 text-center py-8">暂无任务</div>}
                {col.tasks.map(task => (
                  <div key={task.id} className="bg-white rounded-xl p-4 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-start justify-between mb-2">
                      <div className="font-semibold text-slate-900 text-sm flex-1">{task.name}</div>
                      <div className="flex gap-1 ml-2">
                        <button onClick={() => { setEditingTask(task); setShowTaskModal(true); }} className="p-1.5 hover:bg-slate-100 rounded-md text-slate-500">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDeleteTask(task.id)} className="p-1.5 hover:bg-rose-50 rounded-md text-slate-500 hover:text-rose-500">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {task.description && <p className="text-xs text-slate-500 mb-3 line-clamp-2">{task.description}</p>}
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1 text-slate-600">
                        <Users className="w-3.5 h-3.5" /> {task.assignee_name}
                      </div>
                      <div className="flex items-center gap-1 text-slate-600">
                        <Clock className="w-3.5 h-3.5" /> {(task.used_hours || 0).toFixed(1)} / {task.estimated_hours}h
                      </div>
                    </div>
                    <div className="flex gap-1.5 mt-3">
                      {col.key !== 'todo' && <button onClick={() => handleTaskStatusChange(task, 'todo')} className="flex-1 py-1 text-xs rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600">← 待开始</button>}
                      {col.key !== 'in_progress' && <button onClick={() => handleTaskStatusChange(task, 'in_progress')} className="flex-1 py-1 text-xs rounded-md bg-blue-100 hover:bg-blue-200 text-blue-700">进行中</button>}
                      {col.key !== 'done' && <button onClick={() => handleTaskStatusChange(task, 'done')} className="flex-1 py-1 text-xs rounded-md bg-emerald-100 hover:bg-emerald-200 text-emerald-700">已完成 →</button>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <Modal open={showTaskModal} onClose={() => { setShowTaskModal(false); setEditingTask(null); }} title={editingTask ? '编辑任务' : '新建任务'}
          footer={
            <>
              <button onClick={() => { setShowTaskModal(false); setEditingTask(null); }} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
              <button type="submit" form="taskForm" className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium">保存</button>
            </>
          }>
          <form id="taskForm" onSubmit={handleSaveTask} className="space-y-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">任务名称</label>
              <input name="name" defaultValue={editingTask?.name} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">描述</label>
              <textarea name="description" defaultValue={editingTask?.description} rows={3} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none resize-none" /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="block text-sm font-medium text-slate-700 mb-1.5">指派给</label>
                <select name="assigned_to" defaultValue={editingTask?.assigned_to} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none">
                  {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1.5">预估工时(h)</label>
                <input type="number" step="0.1" min="0" name="estimated_hours" defaultValue={editingTask?.estimated_hours} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
            </div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">状态</label>
              <select name="status" defaultValue={editingTask?.status || 'todo'} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none">
                <option value="todo">待开始</option><option value="in_progress">进行中</option><option value="done">已完成</option>
              </select></div>
          </form>
        </Modal>

        {toast && <div className="fixed bottom-8 right-8 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 z-50">
          <Check className="w-5 h-5 text-emerald-400" /> {toast}
        </div>}
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">项目管理</h1>
          <p className="text-slate-500 mt-1">管理项目与任务分配</p>
        </div>
        <button onClick={() => { setEditingProject(null); setShowProjectModal(true); }} className="flex items-center gap-2 px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-medium shadow-lg shadow-amber-500/20 transition-all">
          <Plus className="w-5 h-5" /> 新建项目
        </button>
      </div>

      <div className="grid grid-cols-3 gap-5">
        {projects.map(p => {
          const usage = p.budget_hours > 0 ? Math.round(((p.used_hours || 0) / p.budget_hours) * 100) : 0;
          const over = usage > 100;
          return (
            <div key={p.id} className="bg-white rounded-2xl p-6 border border-slate-100 hover:shadow-lg hover:-translate-y-0.5 transition-all cursor-pointer group" onClick={() => openProjectDetail(p)}>
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                  <FolderKanban className="w-6 h-6 text-white" />
                </div>
                <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                  <button onClick={(e) => { e.stopPropagation(); setEditingProject(p); setShowProjectModal(true); }} className="p-2 hover:bg-slate-100 rounded-lg text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Edit2 className="w-4 h-4" /></button>
                  <button onClick={(e) => { e.stopPropagation(); handleDeleteProject(p.id); }} className="p-2 hover:bg-rose-50 rounded-lg text-slate-500 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
              <h3 className="font-bold text-lg text-slate-900 mb-1">{p.name}</h3>
              <p className="text-sm text-slate-500 mb-4">{p.client}</p>
              <div className="space-y-3">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">预算使用</span>
                  <span className={`font-semibold ${over ? 'text-rose-600' : 'text-slate-700'}`}>{(p.used_hours || 0).toFixed(1)} / {p.budget_hours}h ({usage}%)</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${over ? 'bg-rose-500' : 'bg-gradient-to-r from-indigo-500 to-purple-500'}`} style={{ width: `${Math.min(usage, 100)}%` }} />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <Badge variant={p.status as any}>{projectStatusMap[p.status]}</Badge>
                  <span className="text-xs text-slate-500">{p.task_count || 0} 个任务</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={showProjectModal} onClose={() => { setShowProjectModal(false); setEditingProject(null); }} title={editingProject ? '编辑项目' : '新建项目'}
        footer={
          <>
            <button onClick={() => { setShowProjectModal(false); setEditingProject(null); }} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
            <button type="submit" form="projectForm" className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium">保存</button>
          </>
        }>
        <form id="projectForm" onSubmit={handleSaveProject} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">项目名称</label>
              <input name="name" defaultValue={editingProject?.name} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">客户名称</label>
              <input name="client" defaultValue={editingProject?.client} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">预算工时(h)</label>
              <input type="number" step="0.1" min="0" name="budget_hours" defaultValue={editingProject?.budget_hours} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">时薪标准(¥)</label>
              <input type="number" step="1" min="0" name="hourly_rate" defaultValue={editingProject?.hourly_rate} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">开始日期</label>
              <input type="date" name="start_date" defaultValue={editingProject?.start_date} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">截止日期</label>
              <input type="date" name="end_date" defaultValue={editingProject?.end_date} required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
          </div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">状态</label>
            <select name="status" defaultValue={editingProject?.status || 'active'} className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none">
              <option value="active">进行中</option><option value="completed">已完成</option><option value="archived">已归档</option>
            </select></div>
        </form>
      </Modal>

      {toast && <div className="fixed bottom-8 right-8 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 z-50">
        <Check className="w-5 h-5 text-emerald-400" /> {toast}
      </div>}
    </div>
  );
}
