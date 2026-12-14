import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

const styles = {
  error: { box: 'bg-red-50 text-red-800 ring-red-200', Icon: AlertCircle },
  success: { box: 'bg-emerald-50 text-emerald-800 ring-emerald-200', Icon: CheckCircle2 },
  info: { box: 'bg-sky-50 text-sky-800 ring-sky-200', Icon: Info },
};

export function Alert({ variant = 'info', children, className }: { variant?: keyof typeof styles; children: ReactNode; className?: string }) {
  const { box, Icon } = styles[variant];
  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-lg p-3 text-sm ring-1 ring-inset', box, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  );
}
