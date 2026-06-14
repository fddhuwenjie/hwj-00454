interface BadgeProps {
  variant?: 'pending' | 'approved' | 'rejected' | 'todo' | 'in_progress' | 'done' | 'active' | 'completed' | 'archived' | 'over' | 'warning';
  children?: React.ReactNode;
  size?: 'sm' | 'md';
}

const styles: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800 border-amber-200',
  approved: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  rejected: 'bg-rose-100 text-rose-800 border-rose-200',
  todo: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-blue-100 text-blue-800 border-blue-200',
  done: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  active: 'bg-blue-100 text-blue-800 border-blue-200',
  completed: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  archived: 'bg-slate-100 text-slate-600 border-slate-200',
  over: 'bg-rose-100 text-rose-800 border-rose-200',
  warning: 'bg-orange-100 text-orange-800 border-orange-200'
};

const labels: Record<string, string> = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
  todo: '待开始',
  in_progress: '进行中',
  done: '已完成',
  active: '进行中',
  completed: '已完成',
  archived: '已归档',
  over: '超预算',
  warning: '预警'
};

export default function Badge({ variant = 'todo', children, size = 'sm' }: BadgeProps) {
  return (
    <span className={`inline-flex items-center px-${size === 'sm' ? '2' : '3'} py-0.5 rounded-full text-${size === 'sm' ? 'xs' : 'sm'} font-medium border ${styles[variant] || styles.todo}`}>
      {children || labels[variant] || variant}
    </span>
  );
}
