import { Link } from 'react-router';
import { useClinicBrand } from '../features/clinic/brand';

/** Default mark of the platform, in the clinic's colour, until the clinic adds its own logo. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <rect width="200" height="200" rx="44" className="fill-brand-700" />
      <circle cx="122" cy="46" r="17" className="fill-accent-500" />
      <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="15">
        <path d="M44 84Q96 92 150 72" />
        <path d="M112 86Q104 112 94 128" />
        <path d="M94 128 66 164" />
        <path d="M94 128Q124 132 136 162" />
      </g>
    </svg>
  );
}

export function Logo({ to = '/' }: { to?: string }) {
  const { name, tagline, logoUrl } = useClinicBrand();
  return (
    <Link to={to} className="flex min-w-0 items-center gap-2.5 rounded-md">
      {logoUrl ? <img src={logoUrl} alt="" className="size-9 shrink-0 object-contain" width={36} height={36} /> : <BrandMark className="size-9 shrink-0" />}
      <span className="min-w-0 leading-tight">
        <span className="line-clamp-2 text-base leading-tight font-bold break-words text-slate-900">{name}</span>
        {tagline && <span className="block truncate text-xs font-medium text-brand-700">{tagline}</span>}
      </span>
    </Link>
  );
}
