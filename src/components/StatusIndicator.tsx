import { AlertCircle, AlertTriangle, CheckCircle2, Clock, FileQuestion, ShieldAlert } from 'lucide-react';
import { getStatusLabel } from '../shared/verificationEngine.ts';

interface Props {
  status: string;
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: Props) {
  let colorClass = 'text-slate-600';
  let Icon = Clock;

  switch (status) {
    case 'SUPPORTED':
    case 'READY_FOR_EXPERT_REVIEW':
    case 'ADDRESSED':
    case 'RESOLVED_BY_REVIEWER':
      colorClass = 'text-emerald-700';
      Icon = CheckCircle2;
      break;
    case 'PARTIALLY_SUPPORTED':
    case 'AWAITING_EVIDENCE':
    case 'PENDING':
    case 'WORKER_REPORTED':
    case 'EVIDENCE_SUBMITTED':
      colorClass = 'text-amber-700';
      Icon = Clock;
      break;
    case 'UNCLEAR':
    case 'OPEN':
    case 'PROCESSING_UNAVAILABLE':
      colorClass = 'text-[#D94E07]';
      Icon = AlertTriangle;
      break;
    case 'MISSING':
    case 'INCOMPLETE':
      colorClass = 'text-red-700';
      Icon = FileQuestion;
      break;
    case 'CONTRADICTORY':
    case 'CONFLICT_UNRESOLVED':
      colorClass = 'text-red-700';
      Icon = AlertCircle;
      break;
    case 'REQUIRES_EXPERT_REVIEW':
    case 'REVIEW_REQUIRED':
    case 'ESCALATED_TO_REVIEWER':
    case 'ESCALATED':
      colorClass = 'text-red-800';
      Icon = ShieldAlert;
      break;
    default:
      colorClass = 'text-slate-500';
      Icon = Clock;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono tabular-nums whitespace-nowrap shrink-0 ${
        compact ? 'text-[11px] font-medium' : 'text-xs font-medium'
      } ${colorClass}`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
      <span>{getStatusLabel(status)}</span>
    </span>
  );
}
