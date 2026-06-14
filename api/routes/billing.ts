import express from 'express';
import db from '../db.js';

const router = express.Router();

const getTaxRate = (): number => {
  const setting = db.prepare("SELECT value FROM system_settings WHERE key = 'tax_rate'").get() as { value: string } | undefined;
  return setting ? parseFloat(setting.value) : 0.06;
};

const generateInvoiceNo = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const prefix = `INV${year}${month}`;
  
  const lastInvoice = db.prepare(`
    SELECT invoice_no FROM invoices 
    WHERE invoice_no LIKE ? 
    ORDER BY invoice_no DESC LIMIT 1
  `).get(`${prefix}%`) as { invoice_no: string } | undefined;
  
  let seq = 1;
  if (lastInvoice) {
    const match = lastInvoice.invoice_no.match(/(\d{4})$/);
    if (match) {
      seq = parseInt(match[1]) + 1;
    }
  }
  
  return `${prefix}${String(seq).padStart(4, '0')}`;
};

const getStatusLabel = (status: string): string => {
  const labels: Record<string, string> = {
    draft: '草稿',
    sent: '已发送',
    paid: '已付款',
    overdue: '逾期'
  };
  return labels[status] || status;
};

router.get('/', (req, res) => {
  const { projectId, client, status } = req.query;
  let sql = `
    SELECT i.*, p.name as project_name
    FROM invoices i
    LEFT JOIN projects p ON i.project_id = p.id
    WHERE 1=1
  `;
  const params: (string | number)[] = [];
  
  if (projectId) {
    sql += ' AND i.project_id = ?';
    params.push(projectId as string);
  }
  if (client) {
    sql += ' AND i.client_name LIKE ?';
    params.push(`%${client}%`);
  }
  if (status) {
    sql += ' AND i.status = ?';
    params.push(status as string);
  }
  
  sql += ' ORDER BY i.created_at DESC';
  
  const invoices = db.prepare(sql).all(...params).map((r: any) => ({
    ...r,
    subtotal: Number(r.subtotal),
    tax_rate: Number(r.tax_rate),
    tax_amount: Number(r.tax_amount),
    total_amount: Number(r.total_amount),
    status_label: getStatusLabel(r.status)
  }));
  
  res.json({ success: true, data: invoices });
});

router.get('/:id', (req, res) => {
  const invoice = db.prepare(`
    SELECT i.*, p.name as project_name, p.client
    FROM invoices i
    LEFT JOIN projects p ON i.project_id = p.id
    WHERE i.id = ?
  `).get(req.params.id) as Record<string, any> | undefined;
  
  if (!invoice) {
    return res.status(404).json({ success: false, error: '账单不存在' });
  }
  
  const items = db.prepare(`
    SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY entry_date ASC
  `).all(req.params.id).map((r: any) => ({
    ...r,
    duration_hours: Number(r.duration_hours),
    hourly_rate: Number(r.hourly_rate),
    subtotal: Number(r.subtotal)
  }));
  
  res.json({
    success: true,
    data: {
      ...invoice,
      subtotal: Number(invoice.subtotal),
      tax_rate: Number(invoice.tax_rate),
      tax_amount: Number(invoice.tax_amount),
      total_amount: Number(invoice.total_amount),
      status_label: getStatusLabel(invoice.status),
      items
    }
  });
});

router.post('/generate', (req, res) => {
  const { projectId, startDate, endDate, taxRateOverride } = req.body;
  
  const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as Record<string, any> | undefined;
  if (!project) {
    return res.status(404).json({ success: false, error: '项目不存在' });
  }
  
  const timeEntries = db.prepare(`
    SELECT te.*, m.name as member_name, t.name as task_name, m.hourly_rate
    FROM time_entries te
    LEFT JOIN members m ON te.member_id = m.id
    LEFT JOIN tasks t ON te.task_id = t.id
    WHERE te.project_id = ? 
      AND te.entry_date >= ? 
      AND te.entry_date <= ?
      AND te.end_time IS NOT NULL
      AND te.approval_status = 'approved'
    ORDER BY te.entry_date ASC
  `).all(projectId, startDate, endDate) as Record<string, any>[];
  
  if (timeEntries.length === 0) {
    return res.status(400).json({ success: false, error: '所选时间范围内没有已审批的工时记录' });
  }
  
  const taxRate = taxRateOverride ?? getTaxRate();
  const invoiceNo = generateInvoiceNo();
  
  const subtotal = timeEntries.reduce((sum, e) => {
    return sum + Number(e.duration_hours) * Number(e.hourly_rate);
  }, 0);
  
  const taxAmount = Math.round(subtotal * taxRate * 100) / 100;
  const totalAmount = Math.round((subtotal + taxAmount) * 100) / 100;
  
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30);
  const dueDateStr = dueDate.toISOString().split('T')[0];
  
  const insertInvoice = db.prepare(`
    INSERT INTO invoices (
      invoice_no, project_id, client_name, start_date, end_date,
      subtotal, tax_rate, tax_amount, total_amount, status, due_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)
  `);
  
  const insertItem = db.prepare(`
    INSERT INTO invoice_items (
      invoice_id, time_entry_id, entry_date, member_id, member_name,
      task_id, task_name, duration_hours, hourly_rate, subtotal
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  
  const tx = db.transaction(() => {
    const info = insertInvoice.run(
      invoiceNo, projectId, project.client, startDate, endDate,
      Math.round(subtotal * 100) / 100, taxRate, taxAmount, totalAmount, dueDateStr
    );
    
    const invoiceId = info.lastInsertRowid;
    
    for (const entry of timeEntries) {
      const itemSubtotal = Number(entry.duration_hours) * Number(entry.hourly_rate);
      insertItem.run(
        invoiceId, entry.id, entry.entry_date, entry.member_id, entry.member_name,
        entry.task_id, entry.task_name, Number(entry.duration_hours),
        Number(entry.hourly_rate), Math.round(itemSubtotal * 100) / 100
      );
    }
    
    return invoiceId;
  });
  
  try {
    const invoiceId = tx();
    
    const invoice = db.prepare(`
      SELECT i.*, p.name as project_name
      FROM invoices i
      LEFT JOIN projects p ON i.project_id = p.id
      WHERE i.id = ?
    `).get(invoiceId) as Record<string, any>;
    
    res.json({
      success: true,
      data: {
        ...invoice,
        subtotal: Number(invoice.subtotal),
        tax_rate: Number(invoice.tax_rate),
        tax_amount: Number(invoice.tax_amount),
        total_amount: Number(invoice.total_amount),
        status_label: getStatusLabel(invoice.status)
      }
    });
  } catch (e) {
    res.status(500).json({ success: false, error: '生成账单失败' });
  }
});

router.put('/:id/status', (req, res) => {
  const { status } = req.body;
  const validStatuses = ['draft', 'sent', 'paid', 'overdue'];
  
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, error: '无效的状态' });
  }
  
  const now = new Date().toISOString().split('T')[0];
  const updates: string[] = ['status = ?'];
  const params: (string | number)[] = [status];
  
  if (status === 'sent') {
    updates.push('issued_at = ?');
    params.push(now);
  }
  if (status === 'paid') {
    updates.push('paid_at = ?');
    params.push(now);
  }
  
  params.push(req.params.id);
  
  db.prepare(`UPDATE invoices SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  
  const invoice = db.prepare(`
    SELECT i.*, p.name as project_name
    FROM invoices i
    LEFT JOIN projects p ON i.project_id = p.id
    WHERE i.id = ?
  `).get(req.params.id) as Record<string, any>;
  
  res.json({
    success: true,
    data: {
      ...invoice,
      subtotal: Number(invoice.subtotal),
      tax_rate: Number(invoice.tax_rate),
      tax_amount: Number(invoice.tax_amount),
      total_amount: Number(invoice.total_amount),
      status_label: getStatusLabel(invoice.status)
    }
  });
});

router.put('/:id/notes', (req, res) => {
  const { notes } = req.body;
  db.prepare('UPDATE invoices SET notes = ? WHERE id = ?').run(notes || '', req.params.id);
  res.json({ success: true });
});

router.delete('/:id', (req, res) => {
  const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(req.params.id);
  if (!invoice) {
    return res.status(404).json({ success: false, error: '账单不存在' });
  }
  
  if ((invoice as any).status !== 'draft') {
    return res.status(400).json({ success: false, error: '只能删除草稿状态的账单' });
  }
  
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM invoice_items WHERE invoice_id = ?').run(req.params.id);
    db.prepare('DELETE FROM invoices WHERE id = ?').run(req.params.id);
  });
  
  tx();
  res.json({ success: true });
});

router.get('/:id/print', (req, res) => {
  const invoiceResult = db.prepare(`
    SELECT i.*, p.name as project_name, p.client
    FROM invoices i
    LEFT JOIN projects p ON i.project_id = p.id
    WHERE i.id = ?
  `).get(req.params.id) as Record<string, any> | undefined;
  
  if (!invoiceResult) {
    return res.status(404).json({ success: false, error: '账单不存在' });
  }
  
  const items = db.prepare(`
    SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY entry_date ASC
  `).all(req.params.id);
  
  const fmtMoney = (n: number) => `¥${n.toFixed(2)}`;
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('zh-CN');
  
  const itemsHtml = items.map((item: any, idx: number) => `
    <tr>
      <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: center;">${idx + 1}</td>
      <td style="padding: 8px; border: 1px solid #e5e7eb;">${fmtDate(item.entry_date)}</td>
      <td style="padding: 8px; border: 1px solid #e5e7eb;">${item.member_name}</td>
      <td style="padding: 8px; border: 1px solid #e5e7eb;">${item.task_name}</td>
      <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: right;">${Number(item.duration_hours).toFixed(2)}h</td>
      <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: right;">${fmtMoney(Number(item.hourly_rate))}</td>
      <td style="padding: 8px; border: 1px solid #e5e7eb; text-align: right;">${fmtMoney(Number(item.subtotal))}</td>
    </tr>
  `).join('');
  
  const subtotal = Number(invoiceResult.subtotal);
  const taxAmount = Number(invoiceResult.tax_amount);
  const total = Number(invoiceResult.total_amount);
  const taxRate = (Number(invoiceResult.tax_rate) * 100).toFixed(0);
  
  const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>账单 - ${invoiceResult.invoice_no}</title>
  <style>
    @page { size: A4; margin: 20mm; }
    body { 
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 12px;
      color: #1e293b;
      margin: 0;
      padding: 0;
    }
    .invoice-container {
      max-width: 210mm;
      margin: 0 auto;
      padding: 20px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 30px;
      padding-bottom: 20px;
      border-bottom: 2px solid #334155;
    }
    .logo-placeholder {
      width: 120px;
      height: 60px;
      background: linear-gradient(135deg, #f59e0b, #d97706);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      font-weight: bold;
      font-size: 14px;
      border-radius: 8px;
    }
    .company-info {
      text-align: right;
    }
    .company-name {
      font-size: 18px;
      font-weight: bold;
      color: #1e293b;
      margin-bottom: 4px;
    }
    .company-address {
      color: #64748b;
      font-size: 11px;
    }
    .invoice-title {
      text-align: center;
      font-size: 24px;
      font-weight: bold;
      color: #1e293b;
      margin-bottom: 20px;
      letter-spacing: 4px;
    }
    .invoice-meta {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-bottom: 20px;
      padding: 15px;
      background: #f8fafc;
      border-radius: 8px;
    }
    .meta-item {
      display: flex;
      gap: 8px;
    }
    .meta-label {
      font-weight: 500;
      color: #64748b;
      min-width: 80px;
    }
    .meta-value {
      color: #1e293b;
    }
    .section-title {
      font-size: 14px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 10px;
      padding-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
    }
    th {
      background: #f1f5f9;
      padding: 10px 8px;
      border: 1px solid #e5e7eb;
      font-weight: 600;
      text-align: left;
      font-size: 11px;
      color: #475569;
    }
    .summary {
      margin-left: auto;
      width: 300px;
      margin-bottom: 40px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      border-bottom: 1px dashed #e2e8f0;
    }
    .summary-row.total {
      font-size: 16px;
      font-weight: bold;
      color: #dc2626;
      border-top: 2px solid #e2e8f0;
      border-bottom: none;
      padding-top: 12px;
      margin-top: 4px;
    }
    .summary-label {
      color: #64748b;
    }
    .signature-section {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 40px;
      margin-top: 60px;
    }
    .signature-box {
      text-align: center;
    }
    .signature-line {
      border-bottom: 1px solid #1e293b;
      height: 80px;
      margin-bottom: 8px;
    }
    .signature-label {
      color: #64748b;
      font-size: 11px;
    }
    .notes {
      margin-top: 20px;
      padding: 15px;
      background: #f8fafc;
      border-radius: 8px;
    }
    .notes-title {
      font-weight: 600;
      color: #475569;
      margin-bottom: 8px;
    }
    .footer {
      margin-top: 40px;
      text-align: center;
      color: #94a3b8;
      font-size: 10px;
    }
    .status-badge {
      display: inline-block;
      padding: 4px 12px;
      border-radius: 20px;
      font-size: 11px;
      font-weight: 500;
    }
    .status-draft { background: #e0e7ff; color: #4338ca; }
    .status-sent { background: #fef3c7; color: #92400e; }
    .status-paid { background: #d1fae5; color: #065f46; }
    .status-overdue { background: #fee2e2; color: #991b1b; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="invoice-container">
    <div class="no-print" style="text-align: right; margin-bottom: 20px;">
      <button onclick="window.print()" style="padding: 10px 24px; background: #3b82f6; color: white; border: none; border-radius: 6px; cursor: pointer; font-size: 14px;">打印账单</button>
    </div>
    
    <div class="header">
      <div class="logo-placeholder">LOGO</div>
      <div class="company-info">
        <div class="company-name">Time Tracker Pro Inc.</div>
        <div class="company-address">北京市朝阳区科技园区88号创新大厦</div>
        <div class="company-address">联系电话: 400-888-8888 | 邮箱: billing@timetracker.com</div>
      </div>
    </div>
    
    <h1 class="invoice-title">服 务 结 算 单</h1>
    
    <div style="text-align: right; margin-bottom: 15px;">
      <span class="status-badge status-${invoiceResult.status}">${getStatusLabel(invoiceResult.status)}</span>
    </div>
    
    <div class="invoice-meta">
      <div>
        <div class="meta-item"><span class="meta-label">账单编号:</span><span class="meta-value">${invoiceResult.invoice_no}</span></div>
        <div class="meta-item"><span class="meta-label">客户名称:</span><span class="meta-value">${invoiceResult.client}</span></div>
        <div class="meta-item"><span class="meta-label">项目名称:</span><span class="meta-value">${invoiceResult.project_name}</span></div>
      </div>
      <div>
        <div class="meta-item"><span class="meta-label">计费周期:</span><span class="meta-value">${fmtDate(invoiceResult.start_date)} 至 ${fmtDate(invoiceResult.end_date)}</span></div>
        <div class="meta-item"><span class="meta-label">开票日期:</span><span class="meta-value">${invoiceResult.issued_at ? fmtDate(invoiceResult.issued_at) : fmtDate(invoiceResult.created_at)}</span></div>
        <div class="meta-item"><span class="meta-label">到期日期:</span><span class="meta-value">${fmtDate(invoiceResult.due_date)}</span></div>
      </div>
    </div>
    
    <div class="section-title">工时明细</div>
    <table>
      <thead>
        <tr>
          <th style="width: 40px; text-align: center;">序号</th>
          <th style="width: 100px;">日期</th>
          <th style="width: 80px;">人员</th>
          <th>任务描述</th>
          <th style="width: 80px; text-align: right;">时长</th>
          <th style="width: 100px; text-align: right;">单价</th>
          <th style="width: 100px; text-align: right;">小计</th>
        </tr>
      </thead>
      <tbody>
        ${itemsHtml}
      </tbody>
    </table>
    
    <div class="summary">
      <div class="summary-row">
        <span class="summary-label">合计金额:</span>
        <span>${fmtMoney(subtotal)}</span>
      </div>
      <div class="summary-row">
        <span class="summary-label">税额 (${taxRate}%):</span>
        <span>${fmtMoney(taxAmount)}</span>
      </div>
      <div class="summary-row total">
        <span>应付总计:</span>
        <span>${fmtMoney(total)}</span>
      </div>
    </div>
    
    ${invoiceResult.notes ? `
    <div class="notes">
      <div class="notes-title">备注</div>
      <div>${invoiceResult.notes}</div>
    </div>
    ` : ''}
    
    <div class="signature-section">
      <div class="signature-box">
        <div class="signature-line"></div>
        <div class="signature-label">服务商签字/盖章</div>
        <div class="signature-label">日期: ____________</div>
      </div>
      <div class="signature-box">
        <div class="signature-line"></div>
        <div class="signature-label">客户确认签字</div>
        <div class="signature-label">日期: ____________</div>
      </div>
    </div>
    
    <div class="footer">
      <p>本账单由 Time Tracker Pro 系统自动生成 | 如有疑问请联系 billing@timetracker.com</p>
      <p>感谢您的合作！</p>
    </div>
  </div>
</body>
</html>
  `;
  
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(html);
});

router.get('/settings/tax-rate', (req, res) => {
  const rate = getTaxRate();
  res.json({ success: true, data: { tax_rate: rate } });
});

router.put('/settings/tax-rate', (req, res) => {
  const { taxRate } = req.body;
  const rate = parseFloat(taxRate);
  
  if (isNaN(rate) || rate < 0 || rate > 1) {
    return res.status(400).json({ success: false, error: '税率必须在0-1之间' });
  }
  
  db.prepare(`
    INSERT INTO system_settings (key, value) VALUES ('tax_rate', ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `).run(rate.toString());
  
  res.json({ success: true, data: { tax_rate: rate } });
});

export default router;
