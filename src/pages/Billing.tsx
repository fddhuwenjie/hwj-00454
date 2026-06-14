import { useEffect, useState, useCallback } from 'react';
import Modal from '@/components/Modal';
import { FileText, Plus, Eye, Trash2, Check, Send, DollarSign, AlertCircle, Settings, Printer, Filter, Search } from 'lucide-react';
import { useStore, type Invoice, type InvoiceItem } from '@/store';

const statusOptions = [
  { value: 'all', label: '全部状态', color: 'bg-slate-100 text-slate-700' },
  { value: 'draft', label: '草稿', color: 'bg-slate-100 text-slate-700' },
  { value: 'sent', label: '已发送', color: 'bg-blue-100 text-blue-700' },
  { value: 'paid', label: '已付款', color: 'bg-emerald-100 text-emerald-700' },
  { value: 'overdue', label: '逾期', color: 'bg-rose-100 text-rose-700' },
];

const getStatusColor = (status: string) => {
  return statusOptions.find(o => o.value === status)?.color || 'bg-slate-100 text-slate-700';
};

const getStatusLabel = (status: string) => {
  return statusOptions.find(o => o.value === status)?.label || status;
};

const formatCurrency = (amount: number) => {
  return `¥${amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export default function Billing() {
  const { projects, fetchProjects } = useStore();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [filterClient, setFilterClient] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [taxRate, setTaxRate] = useState(0.06);
  const [toast, setToast] = useState<string | null>(null);

  const [generateForm, setGenerateForm] = useState({
    projectId: '',
    startDate: '',
    endDate: '',
    taxRateOverride: 0.06,
  });

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 2500); };

  const loadInvoices = useCallback(async () => {
    let url = '/api/billing?';
    if (filterClient) url += `client=${encodeURIComponent(filterClient)}&`;
    if (filterStatus && filterStatus !== 'all') url += `status=${filterStatus}&`;
    
    const res = await fetch(url);
    const d = await res.json();
    if (d.success) {
      let data = d.data;
      if (searchText) {
        const search = searchText.toLowerCase();
        data = data.filter((inv: Invoice) => 
          inv.invoice_no.toLowerCase().includes(search) ||
          inv.project_name?.toLowerCase().includes(search) ||
          inv.client_name.toLowerCase().includes(search)
        );
      }
      setInvoices(data);
    }
  }, [filterClient, filterStatus, searchText]);

  const loadTaxRate = useCallback(async () => {
    const res = await fetch('/api/billing/settings/tax-rate');
    const d = await res.json();
    if (d.success) {
      setTaxRate(d.data.tax_rate);
      setGenerateForm(prev => ({ ...prev, taxRateOverride: d.data.tax_rate }));
    }
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    loadInvoices();
    loadTaxRate();
  }, [loadInvoices, loadTaxRate]);

  const handleGenerate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!generateForm.projectId || !generateForm.startDate || !generateForm.endDate) {
      showToast('请填写完整信息');
      return;
    }

    const res = await fetch('/api/billing/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: parseInt(generateForm.projectId),
        startDate: generateForm.startDate,
        endDate: generateForm.endDate,
        taxRateOverride: generateForm.taxRateOverride,
      })
    });

    const d = await res.json();
    if (d.success) {
      setShowGenerateModal(false);
      loadInvoices();
      showToast('账单生成成功');
    } else {
      showToast(d.error || '生成失败');
    }
  };

  const handleViewDetail = async (id: number) => {
    const res = await fetch(`/api/billing/${id}`);
    const d = await res.json();
    if (d.success) {
      setSelectedInvoice(d.data);
      setShowDetailModal(true);
    }
  };

  const handleUpdateStatus = async (id: number, status: string) => {
    const res = await fetch(`/api/billing/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });

    if (res.ok) {
      loadInvoices();
      if (selectedInvoice?.id === id) {
        handleViewDetail(id);
      }
      showToast(`状态已更新为${getStatusLabel(status)}`);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('确定删除该账单？仅草稿状态可删除。')) return;
    
    const res = await fetch(`/api/billing/${id}`, { method: 'DELETE' });
    if (res.ok) {
      loadInvoices();
      showToast('已删除');
    } else {
      const d = await res.json();
      showToast(d.error || '删除失败');
    }
  };

  const handlePrint = (id: number) => {
    window.open(`/api/billing/${id}/print`, '_blank');
  };

  const handleSaveTaxRate = async () => {
    const res = await fetch('/api/billing/settings/tax-rate', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taxRate })
    });

    if (res.ok) {
      setShowSettingsModal(false);
      showToast('税率已更新');
    }
  };

  const stats = {
    total: invoices.length,
    sent: invoices.filter(i => i.status === 'sent').length,
    paid: invoices.filter(i => i.status === 'paid').length,
    overdue: invoices.filter(i => i.status === 'overdue').length,
    totalAmount: invoices.reduce((sum, i) => sum + (i.status === 'paid' ? i.total_amount : 0), 0),
  };

  const clients = Array.from(new Set(projects.map(p => p.client))).filter(Boolean);

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">客户账单管理</h1>
          <p className="text-slate-500 mt-1">生成、管理和导出客户账单</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setShowSettingsModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl font-medium hover:bg-slate-50 transition-all">
            <Settings className="w-4 h-4" /> 税率设置
          </button>
          <button onClick={() => setShowGenerateModal(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl font-medium shadow-lg shadow-emerald-500/20 hover:shadow-xl transition-all">
            <Plus className="w-4 h-4" /> 生成账单
          </button>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-5 mb-8">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center">
              <FileText className="w-5 h-5 text-slate-600" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.total}</div>
          <div className="text-sm text-slate-500 mt-1">账单总数</div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
              <Send className="w-5 h-5 text-blue-600" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.sent}</div>
          <div className="text-sm text-slate-500 mt-1">已发送</div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
              <Check className="w-5 h-5 text-emerald-600" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.paid}</div>
          <div className="text-sm text-slate-500 mt-1">已付款</div>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center">
              <AlertCircle className="w-5 h-5 text-rose-600" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900">{stats.overdue}</div>
          <div className="text-sm text-slate-500 mt-1">已逾期</div>
        </div>
        <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl p-5 text-white shadow-lg">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-white" />
            </div>
          </div>
          <div className="text-2xl font-bold">{formatCurrency(stats.totalAmount)}</div>
          <div className="text-sm text-emerald-100 mt-1">已收款金额</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 mb-6">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-slate-500">
              <Filter className="w-4 h-4" />
              <span className="text-sm font-medium">筛选</span>
            </div>
            <div className="flex-1 max-w-xs">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="text" placeholder="搜索账单号/项目/客户..." value={searchText}
                  onChange={(e) => { setSearchText(e.target.value); loadInvoices(); }}
                  className="w-full pl-9 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none" />
              </div>
            </div>
            <select value={filterClient}
              onChange={(e) => setFilterClient(e.target.value)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none">
              <option value="">全部客户</option>
              {clients.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none">
              {statusOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase tracking-wide">
              <tr>
                <th className="text-left px-5 py-3 font-medium">账单号</th>
                <th className="text-left px-5 py-3 font-medium">项目</th>
                <th className="text-left px-5 py-3 font-medium">客户</th>
                <th className="text-left px-5 py-3 font-medium">计费周期</th>
                <th className="text-right px-5 py-3 font-medium">金额</th>
                <th className="text-center px-5 py-3 font-medium">状态</th>
                <th className="text-left px-5 py-3 font-medium">到期日</th>
                <th className="text-right px-5 py-3 font-medium">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.length === 0 && (
                <tr><td colSpan={8} className="text-center py-12 text-slate-400">暂无账单记录</td></tr>
              )}
              {invoices.map(inv => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-5 py-4">
                    <span className="font-mono text-sm font-semibold text-slate-900">{inv.invoice_no}</span>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-600">{inv.project_name}</td>
                  <td className="px-5 py-4 text-sm text-slate-600">{inv.client_name}</td>
                  <td className="px-5 py-4 text-sm text-slate-600">{inv.start_date} 至 {inv.end_date}</td>
                  <td className="px-5 py-4 text-right text-sm font-semibold text-slate-900">{formatCurrency(inv.total_amount)}</td>
                  <td className="px-5 py-4 text-center">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(inv.status)}`}>
                      {inv.status_label}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-sm text-slate-600">{inv.due_date}</td>
                  <td className="px-5 py-4 text-right">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => handleViewDetail(inv.id)}
                        className="p-2 hover:bg-blue-50 rounded-lg text-blue-600" title="查看详情">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button onClick={() => handlePrint(inv.id)}
                        className="p-2 hover:bg-emerald-50 rounded-lg text-emerald-600" title="打印导出">
                        <Printer className="w-4 h-4" />
                      </button>
                      {inv.status === 'draft' && (
                        <>
                          <button onClick={() => handleUpdateStatus(inv.id, 'sent')}
                            className="p-2 hover:bg-blue-50 rounded-lg text-blue-600" title="标记为已发送">
                            <Send className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDelete(inv.id)}
                            className="p-2 hover:bg-rose-50 rounded-lg text-rose-600" title="删除">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      {inv.status === 'sent' && (
                        <button onClick={() => handleUpdateStatus(inv.id, 'paid')}
                          className="p-2 hover:bg-emerald-50 rounded-lg text-emerald-600" title="标记为已付款">
                          <Check className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={showGenerateModal} onClose={() => setShowGenerateModal(false)}
        title="生成客户账单"
        footer={
          <>
            <button onClick={() => setShowGenerateModal(false)} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
            <button type="submit" form="generateForm" className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium">生成账单</button>
          </>
        }>
        <form id="generateForm" onSubmit={handleGenerate} className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">选择项目</label>
            <select value={generateForm.projectId}
              onChange={(e) => setGenerateForm(prev => ({ ...prev, projectId: e.target.value }))}
              required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none">
              <option value="">请选择项目</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.name} - {p.client}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">开始日期</label>
              <input type="date" value={generateForm.startDate}
                onChange={(e) => setGenerateForm(prev => ({ ...prev, startDate: e.target.value }))}
                required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1.5">结束日期</label>
              <input type="date" value={generateForm.endDate}
                onChange={(e) => setGenerateForm(prev => ({ ...prev, endDate: e.target.value }))}
                required className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none" /></div>
          </div>
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">税率</label>
            <div className="flex items-center gap-3">
              <input type="number" step="0.01" min="0" max="1" value={generateForm.taxRateOverride}
                onChange={(e) => setGenerateForm(prev => ({ ...prev, taxRateOverride: parseFloat(e.target.value) }))}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none" />
              <span className="text-slate-500">({(generateForm.taxRateOverride * 100).toFixed(0)}%)</span>
            </div>
          </div>
          <div className="bg-emerald-50 rounded-xl p-4 text-sm text-emerald-700">
            <div className="flex items-center gap-2 mb-1">
              <AlertCircle className="w-4 h-4" />
              <span className="font-medium">生成说明</span>
            </div>
            <p className="text-emerald-600">系统将自动统计所选时间范围内已审批通过的工时记录，按人员时薪计算费用并生成账单明细。</p>
          </div>
        </form>
      </Modal>

      <Modal open={showDetailModal} onClose={() => { setShowDetailModal(false); setSelectedInvoice(null); }}
        title={`账单详情 - ${selectedInvoice?.invoice_no}`}
        size="xl"
        footer={
          <>
            <button onClick={() => setShowDetailModal(false)} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">关闭</button>
            {selectedInvoice && (
              <>
                <button onClick={() => handlePrint(selectedInvoice.id)}
                  className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium flex items-center gap-1">
                  <Printer className="w-4 h-4" /> 打印导出
                </button>
                {selectedInvoice.status === 'draft' && (
                  <button onClick={() => handleUpdateStatus(selectedInvoice.id, 'sent')}
                    className="px-4 py-2 rounded-lg bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium flex items-center gap-1">
                    <Send className="w-4 h-4" /> 标记已发送
                  </button>
                )}
                {selectedInvoice.status === 'sent' && (
                  <button onClick={() => handleUpdateStatus(selectedInvoice.id, 'paid')}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium flex items-center gap-1">
                    <Check className="w-4 h-4" /> 标记已付款
                  </button>
                )}
              </>
            )}
          </>
        }>
        {selectedInvoice && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">项目名称</span>
                  <span className="font-medium text-slate-900">{selectedInvoice.project_name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">客户名称</span>
                  <span className="font-medium text-slate-900">{selectedInvoice.client_name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">计费周期</span>
                  <span className="font-medium text-slate-900">{selectedInvoice.start_date} 至 {selectedInvoice.end_date}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">开票日期</span>
                  <span className="font-medium text-slate-900">{selectedInvoice.issued_at || '-'}</span>
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">账单状态</span>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${getStatusColor(selectedInvoice.status)}`}>
                    {selectedInvoice.status_label}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">到期日期</span>
                  <span className="font-medium text-slate-900">{selectedInvoice.due_date}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">付款日期</span>
                  <span className="font-medium text-slate-900">{selectedInvoice.paid_at || '-'}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">税率</span>
                  <span className="font-medium text-slate-900">{(selectedInvoice.tax_rate * 100).toFixed(0)}%</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <h4 className="font-bold text-slate-900 mb-4">工时明细</h4>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="text-left px-4 py-2 font-medium text-slate-600">日期</th>
                      <th className="text-left px-4 py-2 font-medium text-slate-600">人员</th>
                      <th className="text-left px-4 py-2 font-medium text-slate-600">任务</th>
                      <th className="text-right px-4 py-2 font-medium text-slate-600">时长</th>
                      <th className="text-right px-4 py-2 font-medium text-slate-600">单价</th>
                      <th className="text-right px-4 py-2 font-medium text-slate-600">小计</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedInvoice.items?.map((item: InvoiceItem, idx: number) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="px-4 py-2 text-slate-600">{item.entry_date}</td>
                        <td className="px-4 py-2 text-slate-600">{item.member_name}</td>
                        <td className="px-4 py-2 text-slate-600">{item.task_name}</td>
                        <td className="px-4 py-2 text-right text-slate-900">{item.duration_hours.toFixed(2)}h</td>
                        <td className="px-4 py-2 text-right text-slate-600">{formatCurrency(item.hourly_rate)}/h</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-900">{formatCurrency(item.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end">
              <div className="w-72 space-y-2 bg-slate-50 rounded-xl p-4">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">小计</span>
                  <span className="font-medium text-slate-900">{formatCurrency(selectedInvoice.subtotal)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-500">税额 ({(selectedInvoice.tax_rate * 100).toFixed(0)}%)</span>
                  <span className="font-medium text-slate-900">{formatCurrency(selectedInvoice.tax_amount)}</span>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between">
                  <span className="font-bold text-slate-900">合计</span>
                  <span className="font-bold text-xl text-emerald-600">{formatCurrency(selectedInvoice.total_amount)}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={showSettingsModal} onClose={() => setShowSettingsModal(false)}
        title="税率设置"
        footer={
          <>
            <button onClick={() => setShowSettingsModal(false)} className="px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm">取消</button>
            <button onClick={handleSaveTaxRate} className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-medium">保存</button>
          </>
        }>
        <div className="space-y-4">
          <div><label className="block text-sm font-medium text-slate-700 mb-1.5">默认税率</label>
            <div className="flex items-center gap-3">
              <input type="number" step="0.01" min="0" max="1" value={taxRate}
                onChange={(e) => setTaxRate(parseFloat(e.target.value))}
                className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none" />
              <span className="text-slate-500">({(taxRate * 100).toFixed(0)}%)</span>
            </div>
          </div>
          <p className="text-sm text-slate-500">设置生成账单时使用的默认税率，可在生成账单时单独调整。</p>
        </div>
      </Modal>

      {toast && <div className="fixed bottom-8 right-8 bg-slate-900 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 z-50">
        <Check className="w-5 h-5 text-emerald-400" /> {toast}
      </div>}
    </div>
  );
}
