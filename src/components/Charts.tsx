import type { TrendPoint, WeightLogPoint } from '../types';

export function CalorieTrendChart({
  data,
  targetCalories,
}: {
  data: TrendPoint[];
  targetCalories: number;
}) {
  if (data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-400">
        Log meals to view your 7-day calorie trend.
      </div>
    );
  }

  const maxVal = Math.max(
    targetCalories * 1.15,
    ...data.map((d) => Math.max(d.calories_in, d.calories_burned)),
    1000
  );
  const chartHeight = 180;
  const chartWidth = 560;
  const padTop = 16;
  const padBottom = 28;
  const padLeft = 42;
  const padRight = 12;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  const targetY = padTop + innerH - (targetCalories / maxVal) * innerH;
  const colW = innerW / data.length;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
        className="w-full h-52 select-none"
        role="img"
        aria-label="7-day calorie intake and burn trend"
      >
        {[0, 0.5, 1].map((frac) => {
          const val = Math.round(maxVal * frac);
          const y = padTop + innerH - frac * innerH;
          return (
            <g key={frac}>
              <line
                x1={padLeft}
                x2={chartWidth - padRight}
                y1={y}
                y2={y}
                stroke="#1E293B"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {val}
              </text>
            </g>
          );
        })}

        <line
          x1={padLeft}
          x2={chartWidth - padRight}
          y1={targetY}
          y2={targetY}
          stroke="#10B981"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {data.map((point, i) => {
          const cx = padLeft + i * colW + colW / 2;
          const inH = Math.max(2, (point.calories_in / maxVal) * innerH);
          const burnH = point.calories_burned > 0 ? Math.max(2, (point.calories_burned / maxVal) * innerH) : 0;
          const inY = padTop + innerH - inH;
          const burnY = padTop + innerH - burnH;
          const overTarget = point.calories_in > targetCalories * 1.1;

          return (
            <g key={point.date}>
              <rect
                x={cx - 13}
                y={inY}
                width="14"
                height={inH}
                rx="3"
                className={overTarget ? 'fill-amber-400' : 'fill-slate-200'}
              >
                <title>{`${point.date}: ${point.calories_in} kcal consumed`}</title>
              </rect>
              {burnH > 0 && (
                <rect
                  x={cx + 3}
                  y={burnY}
                  width="10"
                  height={burnH}
                  rx="3"
                  className="fill-emerald-500"
                >
                  <title>{`${point.date}: ${point.calories_burned} kcal burned`}</title>
                </rect>
              )}
              <text
                x={cx}
                y={chartHeight - 8}
                textAnchor="middle"
                className="fill-slate-400 text-[11px] font-medium"
              >
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400 mt-2">
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-2.5 rounded-sm bg-slate-200 inline-block" />
          Calories Consumed
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-3 h-2.5 rounded-sm bg-emerald-500 inline-block" />
          Exercise Burned
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-4 border-t-2 border-dashed border-emerald-500 inline-block" />
          Daily Target ({targetCalories} kcal)
        </span>
      </div>
    </div>
  );
}

export function WeightTrendChart({
  data,
  targetWeightKg,
}: {
  data: WeightLogPoint[];
  targetWeightKg: number;
}) {
  if (data.length === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-sm text-slate-400">
        No weight check-ins recorded yet.
      </div>
    );
  }

  const weights = data.map((d) => d.weight_kg);
  const minW = Math.floor(Math.min(...weights, targetWeightKg) - 1);
  const maxW = Math.ceil(Math.max(...weights, targetWeightKg) + 1);
  const span = Math.max(2, maxW - minW);

  const w = 420;
  const h = 160;
  const padL = 38;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;

  const getY = (val: number) => padT + innerH - ((val - minW) / span) * innerH;
  const getX = (idx: number) =>
    data.length === 1 ? padL + innerW / 2 : padL + (idx / (data.length - 1)) * innerW;

  const pointsAttr = data.map((d, i) => `${getX(i)},${getY(d.weight_kg)}`).join(' ');
  const targetY = getY(targetWeightKg);

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-44 select-none"
        role="img"
        aria-label="Weight progress trend"
      >
        {[minW, Number(((minW + maxW) / 2).toFixed(1)), maxW].map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line x1={padL} x2={w - padR} y1={y} y2={y} stroke="#1E293B" strokeWidth="1" />
              <text
                x={padL - 6}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {tick}
              </text>
            </g>
          );
        })}

        <line
          x1={padL}
          x2={w - padR}
          y1={targetY}
          y2={targetY}
          stroke="#10B981"
          strokeWidth="1.25"
          strokeDasharray="4 4"
        />

        {data.length > 1 && (
          <polyline
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={pointsAttr}
          />
        )}

        {data.map((d, i) => {
          const cx = getX(i);
          const cy = getY(d.weight_kg);
          const showLabel = i === 0 || i === data.length - 1 || i === Math.floor(data.length / 2);
          return (
            <g key={d.id}>
              <circle cx={cx} cy={cy} r="3.5" className="fill-slate-900 stroke-emerald-400" strokeWidth="2">
                <title>{`${d.log_date}: ${d.weight_kg} kg`}</title>
              </circle>
              {showLabel && (
                <text
                  x={cx}
                  y={h - 6}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-mono"
                >
                  {d.log_date.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="flex items-center justify-between text-xs text-slate-400 mt-1">
        <span>Target Weight: {targetWeightKg} kg</span>
        <span className="font-mono tabular-nums text-slate-200">
          Latest: {data[data.length - 1]?.weight_kg} kg
        </span>
      </div>
    </div>
  );
}
