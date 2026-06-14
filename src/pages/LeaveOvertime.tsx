import { useEffect, useState, useCallback } from 'react';
import Modal from '@/components/Modal';
import { Calendar, Clock, Plus, Check, X, FileText, AlertCircle, CheckCircle2, XCircle, CalendarDays, User } from 'lucide-react';
import { useStore, type OvertimeRecord, type LeaveRecord, type LeaveBalance } from '@/store';

type TabType = 'overtime' | 'leave' | 'approval';

const leaveTypeOptions = [
  { value: 'annual', label: '年假', color: 'bg-blue-100 text-blue-700' },
  { value: 'sick', label: '病假', color: 'bg-rose-100 text-rose-700' },
  { value: 'personal', label: '事假', color: 'bg-amber-100 text-amber-700' },
  { value: 'compensatory', label: '调休', color: 'bg-emerald-100 text-emerald-700' },
];

const getLeaveTypeColor = (type: string) => {
  return leaveTypeOptions.find(o => o.value === type)?.color || 'bg-slate-100 text-slate-700';
};

const getLeaveTypeLabel = (type: string) => {
  return leaveTypeOptions.find(o => o.value === type)?.label || type;
};

const getStatusColor = (status: string) => {
  switch (status) {
    case 'approved': return 'bg-emerald-100 text-emerald-700';
    case 'rejected': return 'bg-rose-100 text-rose-700';
    default: return 'bg-amber-100 text-amber-700';
  }
};

const getStatusLabel = (status: string) => {
  switch (status) {
    case 'approved': return '已批准';
    case 'rejected': return '已驳回';
    default: return '待审批';
  }
};

export default function LeaveOvertime() {
  const { currentUser, fetchMembers } = useStore();
  const [activeTab, setActiveTab] = useState<TabType>('overtime');
  const [overtimeRecords, setOvertimeRecords] = useState<OvertimeRecord[]>([]);
  const [leaveRecords, setLeaveRecords] = useState<LeaveRecord[]>([]);
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>([]);
  const [showOvertimeModal, setShowOvertimeModal] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [overtimeStats, setOvertimeStats] = useState<{ effective_hours: number; pending_hours: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

  const loadData = useCallback(async () => {
    if (!currentUser) return;
    
    const isManager = currentUser.role === 'manager';
    
    const [overtimeRes, leaveRes, balanceRes, statsRes] = await Promise.all([
      fetch(`/api/overtime${isManager ? '' : `?memberId=${currentUser.id}`}`).then(r => r.json()),
      fetch(`/api/leaves${isManager ? '' : `?memberId=${currentUser.id}`}`).then(r => r.json()),
      fetch(`/api/leaves/balances${isManager ? '' : `?memberId=${currentUser.id}`}`).then(r => r.json()),
      fetch(`/api/overtime/stats${isManager ? '' : `?memberId=${currentUser.id}`}`).then(r => r.json()),
    ]);
    
    if (overtimeRes.success) setOvertimeRecords(overtimeRes.data);
    if (leaveRes.success) setLeaveRecords(leaveRes.data);
    if (balanceRes.success) setLeaveBalances(balanceRes.data);
    if (statsRes.success) setOvertimeStats(statsRes.data);
  }, [currentUser]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  useEffect(() => {
    if (currentUser) {
      loadData();
    }
  }, [currentUser, activeTab, loadData]);

  const handleSubmitOvertime = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!currentUser) return;
    
    const fd = new FormData(e.currentTarget);
    const data = Object.fromEntries(fd.entries());
    
    const res = await fetch('/api/overtime', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: currentUser.id,
        overtimeDate: data.overtimeDate,
        startTime: data.startTime,
        endTime: data.endTime,
        reason: data.reason
      })
    });
    
    const d = await res.json();
    if (d.success) {
      setShowOvertimeModal(false);
      loadData();
      showToast('加班申请已提交');
    } else {
      showToast(d.error || '提交失败');
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!currentUser) return;
    
    const fd = new FormData(e.currentTarget);
    const data = Object.fromEntries(fd.entries());
    
    const startDate = data.startDate as string;
    const endDate = data.endDate as string;
    const start = new Date(startDate);
    const end = new Date(endDate);
    let workDays = 0;
    const current = new Date(start);
    while (current <= end) {
      const day = current.getDay();
      if (day >= 1 && day <= 5) workDays++;
      current.setDate(current.getDate() + 1);
    }
    const durationHours = workDays * 8;
    
    const res = await fetch('/api/leaves', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: currentUser.id,
        leaveType: data.leaveType,
        startDate,
        endDate,
        durationHours,
        reason: data.reason
      })
    });
    
    const d = await res.json();
    if (d.success) {
      setShowLeaveModal(false);
      loadData();
      showToast('请假申请已提交');
    } else {
      showToast(d.error || '提交失败');
    }
  };

  const handleApprove = async (type: 'overtime' | 'leave', id: number) => {
    if (!currentUser || currentUser.role !== 'manager') return;
    
    const res = await fetch(`/api/${type}/${id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvedBy: currentUser.id })
    });
    
    if (res.ok) {
      loadData();
      showToast('已批准');
    }
  };

  const handleReject = async (type: 'overtime' | 'leave', id: number) => {
    if (!currentUser || currentUser.role !== 'manager') return;
    
    const res = await fetch(`/api/${type}/${id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvedBy: currentUser.id })
    });
    
    if (res.ok) {
      loadData();
      showToast('已驳回');
    }
  };

  const handleDelete = async (type: 'overtime' | 'leave', id: number) => {
    if (!confirm('确定删除该记录？')) return;
    
    const res = await fetch(`/api/${type}/${id}`, { method: 'DELETE' });
    if (res.ok) {
      loadData();
      showToast('已删除');
    }
  };

  const myBalance = leaveBalances.find(b => b.member_id === currentUser?.id);
  const isManager = currentUser?.role === 'manager';

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">加班与请假管理</h1>
        <p className="text-slate-500 mt-1">加班申请、请假记录与审批管理</p>
      </div>

      {myBalance && (
        <div className="grid grid-cols-4 gap-5 mb-8">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl p-5 text-white shadow-lg">
            <div className="text-blue-100 text-sm mb-1">年假剩余</div>
            <div className="text-3xl font-bold">{myBalance.annual_leave_remaining.toFixed(1)}天</div>
            <div className="text-blue-200 text-xs mt-2">共 {myBalance.annual_leave_total} 天 / 已用 {myBalance.annual_leave_used} 天</div>
          </div>
          <div className="bg-gradient-to-br from-rose-500 to-rose-600 rounded-2xl p-5 text-white shadow-lg">
            <div className="text-rose-100 text-sm mb-1">病假剩余</div>
            <div className="text-3xl font-bold">{myBalance.sick_leave_remaining.toFixed(1)}天</div>
            <div className="text-rose-200 text-xs mt-2">共 {myBalance.sick_leave_total} 天 / 已用 {myBalance.sick_leave_used} 天</div>
          </div>
          <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-2xl p-5 text-white shadow-lg">
            <div className="text-emerald-100 text-sm mb-1">调休剩余</div>
            <div className="text-3xl font-bold">{myBalance.comp_leave_remaining.toFixed(1)}天</div>
            <div className="text-emerald-200 text-xs mt-2">共 {myBalance.comp_leave_total} 天 / 已用 {myBalance.comp_leave_used} 天</div>
          </div>
          <div className="bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl p-5 text-white shadow-lg">
            <div className="text-amber-100 text-sm mb-1">本月有效加班</div>
            <div className="text-3xl font-bold">{overtimeStats?.effective_hours?.toFixed(1) || 0}h</div>
            <div className="text-amber-200 text-xs mt-2">1.5倍系数计算 / 待审批 {overtimeStats?.pending_hours?.toFixed(1) || 0}h</div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-2 bg-slate-100 rounded-xl p-1">
          <button onClick={() => setActiveTab('overtime')}
            className={`px-5 py-2.5 rounded-lg font-medium transition-all ${activeTab === 'overtime' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            <Clock className="w-4 h-4 inline mr-2" /> 加班记录
          </button>
          <button onClick={() => setActiveTab('leave')}
            className={`px-5 py-2.5 rounded-lg font-medium transition-all ${activeTab === 'leave' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            <CalendarDays className="w-4 h-4 inline mr-2" /> 请假记录
          </button>
          {isManager && (
            <button onClick={() => setActiveTab('approval')}
              className={`px-5 py-2.5 rounded-lg font-medium transition-all ${activeTab === 'approval' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              <FileText className="w-4 h-4 inline mr-2" /> 待我审批
              {(overtimeRecords.filter(r => r.approval_status === 'pending').length + leaveRecords.filter(r => r.approval_status === 'pending').length) > 0 && (
                <span className="ml-2 px-2 py-0.5 bg-rose-500 text-white text-xs rounded-full">
                  {overtimeRecords.filter(r => r.approval_status === 'pending').length + leaveRecords.filter(r => r.approval_status === 'pending').length}
                </span>
              )}
            </button>
          )}
        </div>
        <div className="flex gap-3">
          {activeTab === 'overtime' && (
            <button onClick={() => setShowOvertimeModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl font-medium shadow-lg shadow-amber-500/20 hover:shadow-xl transition-all">
              <Plus className="w-4 h-4" /> 提交加班
            </button>
          )}
          {activeTab === 'leave' && (
            <button onClick={() => setShowLeaveModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl font-medium shadow-lg shadow-indigo-500/20 hover:shadow-xl transition-all">
              <Plus className="w-4 h-4" /> 申请请假
            </button>
          )}
        </div>
      </div>

      {activeTab === 'overtime' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
              <tr>
                {isManager && <th className="text-left px-5 py-3 font-medium">申请人</th>}
                <th className="text-left px-5 py-3 font-medium">日期</th>
                <th className="text-left px-5 py-3 font-medium">时间段</th>
                <th className="text-left px-5 py-3 font-medium">时长</th>
                <th className="text-left px-5 py-3 font-medium">有效时长(1.5x)</th>
                <th className="text-left px-5 py-3 font-medium">原因</th>
                <th className="text-left px-5 py-3 font-medium">状态</th>
                <th className="text-right px-5 py-3 font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overtimeRecords.length === 0 && (
                <tr><td colSpan={isManager ? 8 : 7} className="text-center py-12 text-slate-400">暂无加班记录</td></tr>
              )}
              {overtimeRecords.map(r => (
                <tr key={r.id} className="hover:bg-slate-50">
                  {isManager && <td className="px-5 py-4 text-sm font-medium text-slate-900">{r.member_name}</td>}
                  <td className="px-5 py-4 text-sm text-slate-600">{r.overtime_date}</td>
                  <td className="px-5 py-4 text-sm text-slate-600">{r.start_time} - {r.end_time}</td>
                  <td className="px-5 py-4 text-sm font-semibold text-slate-900">{r.duration_hours.toFixed(2)}h</td>
                  <td className="px-5 py-4 text-sm font-semibold text-amber-600">{(r.duration_hours * r.multiplier).toFixed(2)}h</td>
                  <td className="px-5 py-4 text-sm text-slate-600 max-w-xs truncate">{r.reason}</td>
                  <td className="px-5 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(r.approval_status)}`}>
                      {getStatusLabel(r.approval_status)}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    {r.approval_status === 'pending' && (
                      <div className="flex justify-end gap-1">
                        {isManager ? (
                          <>
                            <button onClick={() => handleApprove('overtime', r.id)} className="p-2 hover:bg-emerald-50 rounded-lg text-emerald-600" title="批准">
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleReject('overtime', r.id)} className="p-2 hover:bg-rose-50 rounded-lg text-rose-600" title="驳回">
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <button onClick={() => handleDelete('overtime', r.id)} className="p-2 hover:bg-rose-50 rounded-lg text-slate-500 hover:text-rose-600">
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                    {r.approval_status !== 'pending' && r.approver_name && (
                      <span className="text-xs text-slate-400">{r.approver_name} 处理</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'leave' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
              <tr>
                {isManager && <th className="text-left px-5 py-3 font-medium">申请人</th>}
                <th className="text-left px-5 py-3 font-medium">类型</th>
                <th className="text-left px-5 py-3 font-medium">日期范围</th>
                <th className="text-left px-5 py-3 font-medium">时长</th>
                <th className="text-left px-5 py-3 font-medium">原因</th>
                <th className="text-left px-5 py-3 font-medium">状态</th>
                <th className="text-right px-5 py-3 font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaveRecords.length === 0 && (
                <tr><td colSpan={isManager ? 7 : 6} className="text-center py-12 text-slate-400">暂无请假记录</td></tr>
              )}
              {leaveRecords.map(r => (
                <tr key={r.id} className="hover:bg-slate-50">
                  {isManager && <td className="px-5 py-4 text-sm font-medium text-slate-900">{r.member_name}</td>}
                  <td className="px-5 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getLeaveTypeColor(r.leave_type)}`}>
                      {getLeaveTypeLabel(r.leave_type)}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-600">{r.start_date} 至 {r.end_date}</td>
                  <td className="px-5 py-4 text-sm font-semibold text-slate-900">{(r.duration_hours / 8).toFixed(1)}天 ({r.duration_hours}h)</td>
                  <td className="px-5 py-4 text-sm text-slate-600 max-w-xs truncate">{r.reason || '-'}</td>
                  <td className="px-5 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(r.approval_status)}`}>
                      {getStatusLabel(r.approval_status)}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    {r.approval_status === 'pending' && (
                      <div className="flex justify-end gap-1">
                        {isManager ? (
                          <>
                            <button onClick={() => handleApprove('leave', r.id)} className="p-2 hover:bg-emerald-50 rounded-lg text-emerald-600" title="批准">
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button onClick={() => handleReject('leave', r.id)} className="p-2 hover:bg-rose-50 rounded-lg text-rose-600" title="驳回">
                              <XCircle className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          <button onClick={() => handleDelete('leave', r.id)} className="p-2 hover:bg-rose-50 rounded-lg text-slate-500 hover:text-rose-600">
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                    {r.approval_status !== 'pending' && r.approver_name && (
                      <span className="text-xs text-slate-400">{r.approver_name} 处理</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'approval' && isManager && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500" />
              <h3 className="font-bold text-slate-900">待审批加班</h3>
            </div>
            {overtimeRecords.filter(r => r.approval_status === 'pending').length === 0 ? (
              <div className="p-8 text-center text-slate-400">暂无待审批加班</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {overtimeRecords.filter(r => r.approval_status === 'pending').map(r => (
                  <div key={r.id} className="p-5 flex items-center justify-between hover:bg-slate-50">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
                        <User className="w-5 h-5 text-amber-600" />
                      </div>
                      <div>
                        <div className="font-medium text-slate-900">{r.member_name}</div>
                        <div className="text-sm text-slate-500">
                          {r.overtime_date} {r.start_time}-{r.end_time} · {r.duration_hours}h
                        </div>
                        <div className="text-sm text-slate-400 mt-1">{r.reason}</div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => handleApprove('overtime', r.id)}
                        className="px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 text-sm font-medium flex items-center gap-1">
                        <Check className="w-4 h-4" /> 批准
                      </button>
                      <button onClick={() => handleReject('overtime', r.id)}
                        className="px-4 py-2 bg-rose-500 text-white rounded-lg hover:bg-rose-600 text-sm font-medium flex items-center gap-1">
                        <X className="w-4 h-4" /> 驳回
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-indigo-500" />
              <h3 className="font-bold text-slate-900">待审批请假</h3>
            </div>
            {leaveRecords.filter(r => r.approval_status === 'pending').length === 0 ? (
              <div className="p-8 text-center text-slate-400">暂无待审批请假</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {leaveRecords.filter(r => r.approval_status === 'pending').map(r => (
                  <div key={r.id} className="p-5 flex items-center justify-between hover:bg-slate-50">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center">
                        <User className="w-5 h-5 text-indigo-600" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-slate-900">{r.member_name}</span>
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getLeaveTypeColor(r.leave_type)}`}>
                            {getLeaveTypeLabel(r.leave_type)}
                          </span>
                        </div>
                        <div className="text-sm text-slate-500">
                          {r.start_date} 至 {r.end_date} · {(r.duration_hours / 8).toFixed(1)}天
                        </div>
                        <div className="text-sm text-slate-400 mt-1">{r.reason || '无'}</div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => handleApprove('leave', r.id)}
                        className="px-4 py-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 text-sm font-medium flex items-center gap-1">
                        <Check className="w-4 h-4" /> 批准
                      </button>
                      <button onClick={() => handleReject('leave', r.id)}
                        className="px-4 py-2 bg-rose-500 text-white rounded-lg hover:bg-rose-600 text-sm font-medium flex items-center gap-1">
                        <X className="w-4 h-4" /> 驳回
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <Modal open={showOvertimeModal} onClose={() => setShowOvertimeModal(false)}
        title="提交加班申请"
        footer={
          <>
            <button onClick={() => setShowOvertimeModal(false)} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
            <button type="submit" form="overtimeForm" className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium">提交申请</button>
          </>
        }>
        <form id="overtimeForm" onSubmit={handleSubmitOvertime} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">加班日期</label>
            <input type="date" name="overtimeDate" defaultValue={new Date().toISOString().split('T')[0]} required
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">开始时间</label>
              <input type="time" name="startTime" defaultValue="18:00" required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">结束时间</label>
              <input type="time" name="endTime" defaultValue="21:00" required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none" /></div>
          </div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">加班原因</label>
            <textarea name="reason" rows={3} required placeholder="请描述加班原因..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 outline-none resize-none" /></div>
          <div className="bg-amber-50 rounded-xl p-4 text-sm text-amber-700">
            <div className="flex items-center gap-2 mb-1">
              <AlertCircle className="w-4 h-4" />
              <span className="font-medium">加班说明</span>
            </div>
            <p className="text-amber-600">加班时长将按1.5倍系数计入工时统计，需经理审批后生效。</p>
          </div>
        </form>
      </Modal>

      <Modal open={showLeaveModal} onClose={() => setShowLeaveModal(false)}
        title="申请请假"
        footer={
          <>
            <button onClick={() => setShowLeaveModal(false)} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
            <button type="submit" form="leaveForm" className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium">提交申请</button>
          </>
        }>
        <form id="leaveForm" onSubmit={handleSubmitLeave} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">请假类型</label>
            <select name="leaveType" required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none">
              {leaveTypeOptions.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">开始日期</label>
              <input type="date" name="startDate" defaultValue={new Date().toISOString().split('T')[0]} required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">结束日期</label>
              <input type="date" name="endDate" defaultValue={new Date().toISOString().split('T')[0]} required
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none" /></div>
          </div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">请假原因</label>
            <textarea name="reason" rows={3} placeholder="请描述请假原因..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none resize-none" /></div>
          {myBalance && (
            <div className="bg-indigo-50 rounded-xl p-4 text-sm text-indigo-700">
              <div className="font-medium mb-2">当前假期余额</div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="bg-white/60 rounded-lg p-2 text-center">
                  <div className="font-bold text-indigo-900">{myBalance.annual_leave_remaining.toFixed(1)}天</div>
                  <div className="text-indigo-600">年假</div>
                </div>
                <div className="bg-white/60 rounded-lg p-2 text-center">
                  <div className="font-bold text-indigo-900">{myBalance.sick_leave_remaining.toFixed(1)}天</div>
                  <div className="text-indigo-600">病假</div>
                </div>
                <div className="bg-white/60 rounded-lg p-2 text-center">
                  <div className="font-bold text-indigo-900">{myBalance.comp_leave_remaining.toFixed(1)}天</div>
                  <div className="text-indigo-600">调休</div>
                </div>
              </div>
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
