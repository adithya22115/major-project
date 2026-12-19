import React from 'react';

const StatusBadge = ({ status }) => {
  let colorClass = '';
  let dotClass = '';
  let label = status?.replace('_', ' ');

  switch (status?.toUpperCase()) {
    case 'APPROVED':
    case 'COMPLETED':
    case 'DELIVERED':
      colorClass = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30';
      dotClass   = 'bg-emerald-600 dark:bg-emerald-400';
      break;
    case 'PENDING':
    case 'UNDER_REVIEW':
    case 'IN_TRANSIT':
    case 'ASSIGNED':
      colorClass = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30';
      dotClass   = 'bg-amber-600 dark:bg-amber-400 animate-pulse';
      break;
    case 'REJECTED':
    case 'EXPIRED':
    case 'CANCELLED':
      colorClass = 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-400 dark:border-red-500/30';
      dotClass   = 'bg-red-600 dark:bg-red-400';
      break;
    case 'AVAILABLE':
    case 'DISTRIBUTED':
      colorClass = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/30';
      dotClass   = 'bg-emerald-600 dark:bg-emerald-400';
      break;
    default:
      colorClass = 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-400 dark:border-slate-500/30';
      dotClass   = 'bg-slate-500';
      label      = status || 'UNKNOWN';
  }

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${colorClass}`}>
      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotClass}`} />
      <span className="capitalize">{label?.toLowerCase()}</span>
    </span>
  );
};

export default StatusBadge;
