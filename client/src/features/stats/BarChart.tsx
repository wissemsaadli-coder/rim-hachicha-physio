import { Table2 } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/cn';
import { monthLabel, niceMax, SERIES_COLORS, type Series } from './chartUtils';

interface Props {
  title: string;
  months: string[];
  series: Series[];
  format: (value: number) => string;
  /** Formats gridline labels; defaults to `format`. */
  formatAxis?: (value: number) => string;
  height?: number;
}

export function BarChart({ title, months, series, format, formatAxis = format, height = 176 }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [active, setActive] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const tableId = useId();
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0))));
  const gridlines = [max, max / 2, 0];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {series.length > 1 ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
            {series.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ backgroundColor: SERIES_COLORS[s.color] }} aria-hidden />
                {s.label}
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          aria-expanded={showTable}
          aria-controls={tableId}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
        >
          <Table2 className="size-3.5" aria-hidden />
          {showTable ? t('stats.showChart') : t('stats.showTable')}
        </button>
      </div>

      {showTable ? (
        <div id={tableId} className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr className="border-b border-slate-200 text-start text-xs text-slate-500">
                <th scope="col" className="py-2 pe-3 text-start font-medium">
                  {t('stats.month')}
                </th>
                {series.map((s) => (
                  <th key={s.key} scope="col" className="py-2 ps-3 text-end font-medium">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => (
                <tr key={m} className="border-b border-slate-100 last:border-0">
                  <th scope="row" className="py-1.5 pe-3 text-start font-normal text-slate-700 first-letter:uppercase">
                    {monthLabel(m, lang, true)}
                  </th>
                  {series.map((s) => (
                    <td key={s.key} className="py-1.5 ps-3 text-end tabular-nums text-slate-900">
                      {s.values[i] === null || s.values[i] === undefined ? '—' : format(s.values[i]!)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div id={tableId} role="group" aria-label={title} className="relative flex gap-2" onMouseLeave={() => setActive(null)}>
          {/* Value axis */}
          <div className="flex shrink-0 flex-col justify-between pb-6 text-end text-[11px] tabular-nums text-slate-500" style={{ height }} aria-hidden>
            {gridlines.map((g) => (
              <span key={g} className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">
                {formatAxis(g)}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            {/* Gridlines */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height: height - 24 }} aria-hidden>
              {gridlines.map((g) => (
                <div key={g} className={cn('border-t', g === 0 ? 'border-slate-300' : 'border-dashed border-slate-200')} />
              ))}
            </div>
            <div className="relative flex" style={{ height }}>
              {months.map((m, i) => {
                const label = `${monthLabel(m, lang, true)} : ${series
                  .map((s) => `${s.label} ${s.values[i] === null || s.values[i] === undefined ? '—' : format(s.values[i]!)}`)
                  .join(', ')}`;
                return (
                  <div
                    key={m}
                    tabIndex={0}
                    role="img"
                    aria-label={label}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    className={cn('group relative flex min-w-0 flex-1 flex-col rounded-md outline-offset-0', active === i && 'bg-slate-50')}
                  >
                    <div className="flex flex-1 items-end justify-center gap-0.5 px-1" style={{ maxHeight: height - 24 }}>
                      {series.map((s) => {
                        const v = s.values[i] ?? 0;
                        return (
                          <div
                            key={s.key}
                            className="w-full max-w-5 rounded-t-[4px]"
                            style={{ height: `${(v / max) * 100}%`, minHeight: v > 0 ? 2 : 0, backgroundColor: SERIES_COLORS[s.color] }}
                          />
                        );
                      })}
                    </div>
                    <span className="mt-1 h-5 truncate text-center text-[11px] text-slate-500" aria-hidden>
                      {monthLabel(m, lang)}
                    </span>
                  </div>
                );
              })}
            </div>
            {active !== null && (
              <div
                role="presentation"
                className="pointer-events-none absolute -top-2 z-10 min-w-36 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white shadow-lg"
                style={{
                  insetInlineStart: `${Math.min(((active + 0.5) / months.length) * 100, 100)}%`,
                  // Above the bars so it never hides them; in the second half it opens towards the start to stay inside the card.
                  transform: `translate(${active >= months.length / 2 ? (document.dir === 'rtl' ? '100%' : '-100%') : '0'}, -100%)`,
                }}
                aria-hidden
              >
                <p className="mb-1 font-medium first-letter:uppercase">{monthLabel(months[active]!, lang, true)}</p>
                {series.map((s) => (
                  <p key={s.key} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 rounded-sm" style={{ backgroundColor: SERIES_COLORS[s.color] }} />
                      {s.label}
                    </span>
                    <span className="tabular-nums">{s.values[active] === null || s.values[active] === undefined ? '—' : format(s.values[active]!)}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
