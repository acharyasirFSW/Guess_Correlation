import React from 'react';
import { clamp, classifyCorrelationStrength, formatSignedR } from '../utils/stats';

interface CorrelationScaleProps {
  guessValue: number | null;
  actualValue: number | null;
  checked: boolean;
  onChangeGuess?: (val: number) => void;
}

const MARKS = [-1, -0.5, 0, 0.5, 1];

export const CorrelationScale: React.FC<CorrelationScaleProps> = ({
  guessValue,
  actualValue,
  checked,
  onChangeGuess,
}) => {
  const toPct = (r: number) => ((clamp(r, -1, 1) + 1) / 2) * 100;

  const guessPct = guessValue !== null ? toPct(guessValue) : null;
  const actualPct = actualValue !== null && checked ? toPct(actualValue) : null;

  const bandLeft =
    guessPct !== null && actualPct !== null ? Math.min(guessPct, actualPct) : 0;
  const bandWidth =
    guessPct !== null && actualPct !== null ? Math.abs(guessPct - actualPct) : 0;

  const sliderVal = guessValue ?? 0;
  const sliderValueText = `${formatSignedR(sliderVal, 2)}, ${classifyCorrelationStrength(sliderVal).label}`;

  return (
    <div className="pt-1 pb-0.5">
      <div className="relative h-7 flex items-center">
        {/* Base scale line */}
        <div className="w-full h-[4px] bg-[#b8c7d9] rounded-full relative">
          {/* Center zero tick */}
          <div
            className="absolute top-[-4px] w-[2px] h-[12px] bg-[#3d4854]"
            style={{ left: '50%', transform: 'translateX(-50%)' }}
          />
          {MARKS.filter((m) => m !== 0).map((m) => (
            <div
              key={m}
              className="absolute top-[-3px] w-[1.5px] h-[10px] bg-[#526071]"
              style={{ left: `${toPct(m)}%`, transform: 'translateX(-50%)' }}
            />
          ))}

          {/* Error delta span after reveal */}
          {checked && guessPct !== null && actualPct !== null && bandWidth > 0.2 && (
            <div
              className="absolute top-[-1px] h-[6px] bg-[#991b1b]/30 border-x border-[#991b1b]/75"
              style={{ left: `${bandLeft}%`, width: `${bandWidth}%` }}
            />
          )}

          {/* Actual r marker after check */}
          {checked && actualPct !== null && actualValue !== null && (
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rotate-45 bg-[#991b1b] border-[1.5px] border-white shadow-sm z-20"
              style={{ left: `${actualPct}%` }}
              title={`Actual r = ${formatSignedR(actualValue)}`}
            />
          )}

          {/* User guess marker after check */}
          {checked && guessPct !== null && guessValue !== null && (
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#004f8c] border-[1.5px] border-white shadow-sm z-10"
              style={{ left: `${guessPct}%` }}
              title={`Your guess = ${formatSignedR(guessValue)}`}
            />
          )}
        </div>

        {/* Interactive slider when guessing */}
        {!checked && onChangeGuess && (
          <input
            type="range"
            min={-1}
            max={1}
            step={0.01}
            value={sliderVal}
            onChange={(e) => onChangeGuess(Number(e.target.value))}
            aria-label="Slide to choose your guess for linear correlation coefficient r"
            aria-valuetext={sliderValueText}
            className="r-slider absolute inset-0 w-full m-0 z-20"
          />
        )}
      </div>

      <div
        className="flex items-center justify-between text-[13px] font-medium tabular-nums text-[#334155] mt-0.5"
        aria-hidden="true"
      >
        {MARKS.map((m) => (
          <span key={m}>{m === 0 ? '0' : m > 0 ? `+${m}` : `−${Math.abs(m)}`}</span>
        ))}
      </div>

      {checked && guessValue !== null && actualValue !== null && (
        <div className="mt-1.5 flex items-center gap-4 text-[13px] text-[#334155]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full bg-[#004f8c]" aria-hidden="true" />
            Guess <strong className="tabular-nums text-[#14181f]">{formatSignedR(guessValue)}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rotate-45 bg-[#991b1b]" aria-hidden="true" />
            Actual <strong className="tabular-nums text-[#14181f]">{formatSignedR(actualValue)}</strong>
          </span>
        </div>
      )}
    </div>
  );
};
