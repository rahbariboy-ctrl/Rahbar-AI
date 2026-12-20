import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Clock,
  Loader2,
  PauseCircle,
  ShieldAlert,
} from 'lucide-react';

interface StatusLabelProps {
  status: string;
}

const STATUS_MAP: Record<
  string,
  { label: string; colorClass: string; Icon: typeof CheckCircle2; spin?: boolean }
> = {
  connected: { label: 'Connected', colorClass: 'text-emerald-400', Icon: CheckCircle2 },
  completed: { label: 'Completed', colorClass: 'text-emerald-400', Icon: CheckCircle2 },
  approved: { label: 'Approved', colorClass: 'text-emerald-400', Icon: CheckCircle2 },
  success: { label: 'Success', colorClass: 'text-emerald-400', Icon: CheckCircle2 },
  idle: { label: 'Ready', colorClass: 'text-slate-300', Icon: CheckCircle2 },
  running: { label: 'Running', colorClass: 'text-blue-400', Icon: Loader2, spin: true },
  planning: { label: 'Planning', colorClass: 'text-blue-400', Icon: Loader2, spin: true },
  verifying: { label: 'Verifying', colorClass: 'text-violet-400', Icon: Loader2, spin: true },
  scheduled: { label: 'Scheduled', colorClass: 'text-blue-300', Icon: Clock },
  created: { label: 'Created', colorClass: 'text-slate-300', Icon: Clock },
  draft: { label: 'Draft', colorClass: 'text-slate-300', Icon: Clock },
  awaiting_approval: {
    label: 'Awaiting Approval',
    colorClass: 'text-amber-400',
    Icon: ShieldAlert,
  },
  configuration_required: {
    label: 'Configuration Required',
    colorClass: 'text-amber-400',
    Icon: AlertCircle,
  },
  not_connected: {
    label: 'Not Connected',
    colorClass: 'text-slate-400',
    Icon: Ban,
  },
  not_connected_blocked: {
    label: 'Blocked · Not Connected',
    colorClass: 'text-amber-400',
    Icon: Ban,
  },
  paused: { label: 'Paused', colorClass: 'text-slate-400', Icon: PauseCircle },
  cancelled: { label: 'Cancelled', colorClass: 'text-slate-400', Icon: Ban },
  failed: { label: 'Failed', colorClass: 'text-rose-400', Icon: AlertCircle },
  error: { label: 'Error', colorClass: 'text-rose-400', Icon: AlertCircle },
};

export function StatusLabel({ status }: StatusLabelProps) {
  const cfg = STATUS_MAP[status] || {
    label: status.replace(/_/g, ' '),
    colorClass: 'text-slate-300',
    Icon: Clock,
  };
  const Icon = cfg.Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.colorClass}`}>
      <Icon className={`w-3.5 h-3.5 shrink-0 ${cfg.spin ? 'animate-spin' : ''}`} />
      <span>{cfg.label}</span>
    </span>
  );
}
