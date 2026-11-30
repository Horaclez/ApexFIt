import React from 'react';

/** Marca de ApexFit (cumbre + pulso), para encabezados y pantallas vacías. */
export const ApexMark: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 1024 1024" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="apexInk" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#34D399" />
        <stop offset="1" stopColor="#38BDF8" />
      </linearGradient>
    </defs>
    <g fill="none" stroke="url(#apexInk)" strokeWidth="84" strokeLinecap="round" strokeLinejoin="round">
      <path d="M236 782 L512 240 L788 782" />
      <path d="M334 604 H440 L486 514 L548 700 L592 604 H690" />
    </g>
  </svg>
);

/** Control segmentado para sub-secciones. */
export function SubTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex gap-1 bg-zinc-950 border border-zinc-800 rounded-xl p-1 overflow-x-auto" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className={`flex-1 whitespace-nowrap px-3 py-2 rounded-lg text-xs font-semibold ${
            active === t.id ? 'bg-zinc-800 text-white shadow-[inset_0_-2px_0_var(--signal)]' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Anillo de progreso con número grande al centro. */
export const Ring: React.FC<{
  value: number;
  max: number;
  size?: number;
  stroke?: number;
  label: string;
  unit?: string;
  caption?: string;
  tone?: 'signal' | 'ice' | 'amber';
}> = ({ value, max, size = 120, stroke = 10, label, unit, caption, tone = 'signal' }) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  const color = tone === 'ice' ? '#52c1fb' : tone === 'amber' ? '#fbbf24' : '#3fe0a4';
  return (
    <div className="flex flex-col items-center" style={{ width: size }}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${Math.round(value)} de ${Math.round(max)}`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1d2622" strokeWidth={stroke} />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: 'stroke-dashoffset 500ms ease-out' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span className="font-display text-3xl text-white">{Math.round(value)}</span>
          {unit && <span className="text-[11px] text-zinc-500 mt-0.5">{unit}</span>}
        </div>
      </div>
      <div className="mt-1.5 text-xs font-semibold text-zinc-300">{label}</div>
      {caption && <div className="text-[11px] text-zinc-500">{caption}</div>}
    </div>
  );
};

/** Gráfico de líneas simple en SVG (sin librerías). */
export const LineChart: React.FC<{
  series: { values: number[]; color: string; dashed?: boolean; dots?: boolean }[];
  height?: number;
  unit?: string;
  yPad?: number;
  /** Línea horizontal de referencia (p. ej. una meta). */
  refLine?: { value: number; label: string };
  xLabels?: [string, string];
}> = ({ series, height = 130, unit = '', yPad = 0.5, refLine, xLabels }) => {
  const W = 320;
  const H = height;
  const pad = 10;
  const all = series.flatMap((s) => s.values).concat(refLine ? [refLine.value] : []);
  if (all.length === 0) return null;
  const min = Math.min(...all) - yPad;
  const max = Math.max(...all) + yPad;
  const n = Math.max(...series.map((s) => s.values.length));
  const x = (i: number) => (n <= 1 ? W / 2 : pad + (i / (n - 1)) * (W - pad * 2));
  const y = (v: number) => H - pad - ((v - min) / (max - min || 1)) * (H - pad * 2);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} role="img" aria-label="Gráfico de evolución">
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={pad} x2={W - pad} y1={pad + f * (H - pad * 2)} y2={pad + f * (H - pad * 2)} stroke="#1d2622" strokeWidth="1" />
        ))}
        {refLine && (
          <g>
            <line x1={pad} x2={W - pad} y1={y(refLine.value)} y2={y(refLine.value)} stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="4 4" />
            <text x={W - pad} y={y(refLine.value) - 4} textAnchor="end" fontSize="10" fill="#fbbf24">
              {refLine.label}
            </text>
          </g>
        )}
        {series.map((s, si) => (
          <g key={si}>
            <path
              d={s.values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={s.dashed ? 1.4 : 2.6}
              strokeDasharray={s.dashed ? '3 3' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {s.dots &&
              s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r="2.6" fill={s.color} />)}
          </g>
        ))}
      </svg>
      <div className="flex justify-between text-[11px] text-zinc-500 font-mono">
        <span>{xLabels?.[0] ?? ''}</span>
        <span>
          {min.toFixed(1)}–{max.toFixed(1)} {unit}
        </span>
        <span>{xLabels?.[1] ?? ''}</span>
      </div>
    </div>
  );
};

/** Barra de progreso fina con el degradado de la marca. */
export const ProgressBar: React.FC<{ pct: number; className?: string }> = ({ pct, className = '' }) => (
  <div className={`w-full h-2 bg-zinc-900 rounded-full overflow-hidden ${className}`}>
    <div className="h-full signal-fill rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, transition: 'width 500ms ease-out' }} />
  </div>
);

/** Número grande con etiqueta (datos clave sin caja). */
export const BigStat: React.FC<{ label: string; value: string; unit?: string; tone?: 'default' | 'signal' | 'ice' }> = ({
  label,
  value,
  unit,
  tone = 'default',
}) => (
  <div>
    <div className="text-[11px] uppercase tracking-wider text-zinc-500">{label}</div>
    <div className={`font-display text-4xl leading-none mt-1 ${tone === 'signal' ? 'text-emerald-400' : tone === 'ice' ? 'text-sky-400' : 'text-white'}`}>
      {value}
      {unit && <span className="text-base text-zinc-500 ml-1">{unit}</span>}
    </div>
  </div>
);

export const EmptyState: React.FC<{ title: string; hint?: string; children?: React.ReactNode }> = ({ title, hint, children }) => (
  <div className="text-center py-8 px-4 space-y-2">
    <ApexMark className="w-10 h-10 mx-auto opacity-60" />
    <p className="text-sm font-semibold text-zinc-300">{title}</p>
    {hint && <p className="text-xs text-zinc-500 max-w-xs mx-auto">{hint}</p>}
    {children}
  </div>
);
