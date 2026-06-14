import { useEffect, useState } from 'react';
import Modal from '@/components/Modal';
import Badge from '@/components/Badge';
import { CheckSquare, X, Check, Clock, Download, Lock, History, AlertCircle, User } from 'lucide-react';
import { useStore, type TimeEntry } from '@/store';

interface ApprovalLog {
  id: number;
  time_entry_id: number;
  approved_by: number;
  action: string;
  comment: string;
  created_at: string;
  approver_name: string;
  entry_date: string;
  duration_hours: number;
  project_name: string;
  task_name: string;
  member_name: string;
}

interface MonthLock {
  id: number;
  month: string;
  locked_by: number;
  locked_at: string;
  locker_name: string;
}

type TabType = 'pending' | 'history' | 'locks';

export default function Approvals() {
  const { currentUser, members, fetchMembers } = useStore();
  const [activeTab, setActiveTab] = useState<TabType>('pending');
  const [pendingEntries, setPendingEntries] = useState<TimeEntry[]>([]);
  const [approvalHistory, setApprovalHistory] = useState<ApprovalLog[]>([]);
  const [monthLocks, setMonthLocks] = useState<MonthLock[]>([]);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectingEntry, setRejectingEntry] = useState<TimeEntry | null>(null);
  const [rejectComment, setRejectComment] = useState('');
  const [showLockModal, setShowLockModal] = useState(false);
  const [lockMonth, setLockMonth] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

  useEffect(() => {
    fetchMembers();
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    try {
      if (activeTab === 'pending') {
        const res = await fetch('/api/approvals');
        const d = await res.json();
        if (d.success) setPendingEntries(d.data);
      } else if (activeTab === 'history') {
        const res = await fetch('/api/approvals/history');
        const d = await res.json();
        if (d.success) setApprovalHistory(d.data);
      } else if (activeTab === 'locks') {
        const res = await fetch('/api/approvals/locks');
        const d = await res.json();
        if (d.success) setMonthLocks(d.data);
      }
    } catch (e) { console.error(e); }
  };

  const handleApprove = async (entry: TimeEntry) => {
    if (!currentUser) return;
    if (!confirm('确定通过此条工时记录？')) return;
    try {
      const res = await fetch(`/api/approvals/${entry.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvedBy: currentUser.id, comment: '' })
      });
      if (res.ok) {
        loadData();
        showToast('已通过审批');
      }
    } catch (e) { console.error(e); }
  };

  const handleReject = async () => {
    if (!rejectingEntry || !currentUser) return;
    try {
      const res = await fetch(`/api/approvals/${rejectingEntry.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvedBy: currentUser.id, comment: rejectComment })
      });
      if (res.ok) {
        setShowRejectModal(false);
        setRejectingEntry(null);
        setRejectComment('');
        loadData();
        showToast('已驳回该记录');
      }
    } catch (e) { console.error(e); }
  };

  const handleLockMonth = async () => {
    if (!currentUser || !lockMonth) return;
    if (!confirm(`确定锁定 ${lockMonth} 的工时记录？锁定后将无法修改。`)) return;
    try {
      const res = await fetch('/api/approvals/locks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ month: lockMonth, lockedBy: currentUser.id })
      });
      if (res.ok) {
        setShowLockModal(false);
        setLockMonth('');
        loadData();
        showToast('已锁定该月记录');
      } else {
        const d = await res.json();
        alert(d.error || '锁定失败');
      }
    } catch (e) { console.error(e); }
  };

  const openRejectModal = (entry: TimeEntry) => {
    setRejectingEntry(entry);
    setRejectComment('');
    setShowRejectModal(true);
  };

  const exportWeeklyCSV = () => {
    window.open('/api/reports/weekly-csv', '_blank');
  };

  const tabs = [
    { key: 'pending' as TabType, label: '待审批', icon: Clock, count: pendingEntries.length },
    { key: 'history' as TabType, label: '审批历史', icon: History },
    { key: 'locks' as TabType, label: '月度锁定', icon: Lock },
  ];

  const isManager = currentUser?.role === 'manager';

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">导出与审批</h1>
          <p className="text-slate-500 mt-1">工时审批、导出与月度锁定管理</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={exportWeeklyCSV}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-sm font-medium transition-all shadow-lg shadow-emerald-500/20"
          >
            <Download className="w-4 h-4" /> 导出周报 CSV
          </button>
          {isManager && (
            <button
              onClick={() => {
                const now = new Date();
                setLockMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
                setShowLockModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-medium transition-all shadow-lg shadow-amber-500/20"
            >
              <Lock className="w-4 h-4" /> 锁定本月
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100">
        <div className="p-5 border-b border-slate-100">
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
                  {tab.count !== undefined && tab.count > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      activeTab === tab.key ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {activeTab === 'pending' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">日期</th>
                  <th className="text-left px-5 py-3 font-medium">项目</th>
                  <th className="text-left px-5 py-3 font-medium">任务</th>
                  <th className="text-left px-5 py-3 font-medium">成员</th>
                  <th className="text-left px-5 py-3 font-medium">描述</th>
                  <th className="text-right px-5 py-3 font-medium">时长</th>
                  <th className="text-right px-5 py-3 font-medium">成本</th>
                  <th className="text-center px-5 py-3 font-medium">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingEntries.length === 0 && (
                  <tr><td colSpan={8} className="text-center py-16 text-slate-400">
                    <div className="flex flex-col items-center gap-2">
                      <Check className="w-12 h-12 text-emerald-300" />
                      <span>暂无待审批记录</span>
                    </div>
                  </td></tr>
                )}
                {pendingEntries.map(e => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 text-sm text-slate-600">{e.entry_date}</td>
                    <td className="px-5 py-4 text-sm font-medium text-slate-900">{e.project_name}</td>
                    <td className="px-5 py-4 text-sm text-slate-600">{e.task_name}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold">
                          {e.member_name?.charAt(0)}
                        </div>
                        <span className="text-sm text-slate-700">{e.member_name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-600 max-w-xs truncate">{e.description || '-'}</td>
                    <td className="px-5 py-4 text-sm font-semibold text-slate-900 text-right">{e.duration_hours?.toFixed(2)}h</td>
                    <td className="px-5 py-4 text-sm font-bold text-slate-900 text-right">¥{((e.duration_hours || 0) * (e.hourly_rate || 0)).toFixed(0)}</td>
                    <td className="px-5 py-4">
                      {isManager ? (
                        <div className="flex justify-center gap-2">
                          <button
                            onClick={() => handleApprove(e)}
                            className="p-2 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 rounded-lg transition-colors"
                            title="通过"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openRejectModal(e)}
                            className="p-2 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg transition-colors"
                            title="驳回"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">等待经理审批</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
                <tr>
                  <th className="text-left px-5 py-3 font-medium">时间</th>
                  <th className="text-left px-5 py-3 font-medium">审批人</th>
                  <th className="text-left px-5 py-3 font-medium">操作</th>
                  <th className="text-left px-5 py-3 font-medium">成员</th>
                  <th className="text-left px-5 py-3 font-medium">项目</th>
                  <th className="text-left px-5 py-3 font-medium">任务</th>
                  <th className="text-right px-5 py-3 font-medium">时长</th>
                  <th className="text-left px-5 py-3 font-medium">备注</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {approvalHistory.length === 0 && (
                  <tr><td colSpan={8} className="text-center py-16 text-slate-400">暂无审批历史</td></tr>
                )}
                {approvalHistory.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4 text-sm text-slate-600">{log.created_at}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-white text-xs font-bold">
                          {log.approver_name?.charAt(0)}
                        </div>
                        <span className="text-sm text-slate-700">{log.approver_name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <Badge variant={log.action === 'approve' ? 'approved' : 'rejected'}>
                        {log.action === 'approve' ? '通过' : '驳回'}
                      </Badge>
                    </td>
                    <td className="px-5 py-4 text-sm text-slate-600">{log.member_name}</td>
                    <td className="px-5 py-4 text-sm font-medium text-slate-900">{log.project_name}</td>
                    <td className="px-5 py-4 text-sm text-slate-600">{log.task_name}</td>
                    <td className="px-5 py-4 text-sm font-semibold text-slate-900 text-right">{log.duration_hours?.toFixed(2)}h</td>
                    <td className="px-5 py-4 text-sm text-slate-500 max-w-xs truncate">{log.comment || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'locks' && (
          <div className="p-5">
            {monthLocks.length === 0 ? (
              <div className="text-center py-16 text-slate-400">
                <Lock className="w-12 h-12 mx-auto mb-3 text-slate-300" />
                <p>暂无月度锁定记录</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-4">
                {monthLocks.map(lock => (
                  <div key={lock.id} className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-200 flex items-center justify-center">
                          <Lock className="w-5 h-5 text-slate-600" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{lock.month}</div>
                          <div className="text-xs text-slate-500">已锁定</div>
                        </div>
                      </div>
                      <Badge variant="approved">已锁定</Badge>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center gap-2 text-slate-600">
                        <User className="w-4 h-4" />
                        <span>操作人: {lock.locker_name}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-600">
                        <Clock className="w-4 h-4" />
                        <span>锁定时间: {lock.locked_at}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {!isManager && activeTab === 'pending' && (
        <div className="mt-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <div className="font-medium text-amber-800">经理权限</div>
            <div className="text-sm text-amber-700 mt-1">
              您当前身份为团队成员，仅经理可以审批工时记录。请在左下角切换到经理身份进行审批操作。
            </div>
          </div>
        </div>
      )}

      <Modal
        open={showRejectModal}
        onClose={() => { setShowRejectModal(false); setRejectingEntry(null); }}
        title="驳回工时记录"
        footer={
          <>
            <button onClick={() => { setShowRejectModal(false); setRejectingEntry(null); }} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
            <button onClick={handleReject} className="px-4 py-2 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-sm font-medium">确认驳回</button>
          </>
        }
      >
        {rejectingEntry && (
          <div className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">项目</span>
                <span className="font-medium text-slate-900">{rejectingEntry.project_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">任务</span>
                <span className="font-medium text-slate-900">{rejectingEntry.task_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">成员</span>
                <span className="font-medium text-slate-900">{rejectingEntry.member_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">时长</span>
                <span className="font-bold text-slate-900">{rejectingEntry.duration_hours?.toFixed(2)}h</span>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">驳回原因</label>
              <textarea
                value={rejectComment}
                onChange={e => setRejectComment(e.target.value)}
                rows={3}
                placeholder="请输入驳回原因..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 outline-none resize-none"
              />
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={showLockModal}
        onClose={() => { setShowLockModal(false); setLockMonth(''); }}
        title="锁定月度工时"
        footer={
          <>
            <button onClick={() => { setShowLockModal(false); setLockMonth(''); }} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
            <button onClick={handleLockMonth} className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium">确认锁定</button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-amber-700">
                <div className="font-medium mb-1">锁定后不可修改</div>
                <div>锁定后该月份的所有工时记录将无法编辑或删除，待审批记录将自动标记为已通过。请谨慎操作。</div>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">选择月份</label>
            <input
              type="month"
              value={lockMonth}
              onChange={e => setLockMonth(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none"
            />
          </div>
        </div>
      </Modal>

      {toast && <div className="fixed bottom-8 right-8 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 z-50">
        <Check className="w-5 h-5 text-emerald-400" /> {toast}
      </div>}
    </div>
  );
}
