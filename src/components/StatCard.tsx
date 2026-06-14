import { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: number;
  color?: 'amber' | 'blue' | 'green' | 'red' | 'indigo';
  action?: ReactNode;
}

const colorMap = {
  amber: 'from-amber-400 to-orange-500',
  blue: 'from-blue-500 to-indigo-600',
  green: 'from-emerald-400 to-green-600',
  red: 'from-rose-500 to-red-600',
  indigo: 'from-indigo-500 to-purple-600'
};

export default function StatCard({ title, value, subtitle, icon: Icon, trend, color = 'amber', action }: StatCardProps) {
  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 relative overflow-hidden group hover:shadow-lg transition-all duration-300">
      <div className={`absolute -right-10 -top-10 w-32 h-32 bg-gradient-to-br ${colorMap[color]} opacity-10 rounded-full group-hover:scale-110 transition-transform duration-500`} />
      <div className="relative">
        <div className="flex items-start justify-between mb-4">
          <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${colorMap[color]} flex items-center justify-center shadow-lg`}>
            <Icon className="w-6 h-6 text-white" />
          </div>
          {action}
        </div>
        <div className="text-sm text-slate-500 mb-1">{title}</div>
        <div className="text-3xl font-bold text-slate-900 tracking-tight">{value}</div>
        {(subtitle || trend !== undefined) && (
          <div className="flex items-center gap-2 mt-3">
            {trend !== undefined && (
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                trend >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
              }`}>
                {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%
              </span>
            )}
            {subtitle && <span className="text-xs text-slate-500">{subtitle}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
