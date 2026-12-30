import React, { useState } from 'react';

const CHART_ROWS = [
  { posRange: 'r = 1', posLabel: 'Perfect Positive Correlation', negRange: 'r = −1', negLabel: 'Perfect Negative Correlation' },
  { posRange: '0.80 ≤ r', posLabel: 'Very Strong Positive Correlation', negRange: 'r ≤ −0.80', negLabel: 'Very Strong Negative Correlation' },
  { posRange: '0.60 ≤ r < 0.80', posLabel: 'Strong Positive Correlation', negRange: '−0.80 < r ≤ −0.60', negLabel: 'Strong Negative Correlation' },
  { posRange: '0.40 ≤ r < 0.60', posLabel: 'Moderate Positive Correlation', negRange: '−0.60 < r ≤ −0.40', negLabel: 'Moderate Negative Correlation' },
  { posRange: '0.20 ≤ r < 0.40', posLabel: 'Weak Positive', negRange: '−0.40 < r ≤ −0.20', negLabel: 'Weak Negative' },
  { posRange: '0 ≤ r < 0.20', posLabel: 'No Correlation to Very Weak or Negligible', negRange: '−0.20 < r ≤ 0', negLabel: 'No Correlation or Very Weak or Negligible' },
];

export const AboutHelp: React.FC = () => {
  const [open, setOpen] = useState(false);

  return (
    <section
      aria-label="About Pearson correlation and strength chart"
      className="pt-4 mt-5 border-t border-[#cbd5e1]"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="about-correlation-panel"
        className="inline-flex items-center gap-1.5 min-h-[40px] pr-2 text-[15.5px] font-semibold text-[#14181f] hover:text-[#004f8c] cursor-pointer transition-colors"
      >
        <span
          className={`inline-block text-[13px] transition-transform duration-150 ${
            open ? 'rotate-90' : ''
          }`}
          aria-hidden="true"
        >
          ▶
        </span>
        About Pearson correlation &amp; strength chart
      </button>

      {open && (
        <div
          id="about-correlation-panel"
          className="mt-2.5 rounded-[4px] border border-[#b8c7d9] bg-[#f4f8fc] p-4 space-y-3 text-[14px] text-[#1f2937] leading-relaxed"
        >
          <p>
            The linear correlation coefficient <span className="font-semibold">r</span>{' '}
            measures the strength and direction of a straight-line relationship between{' '}
            <span>x</span> and <span>y</span>, from{' '}
            <span className="font-semibold">−1</span> (perfect negative) to{' '}
            <span className="font-semibold">+1</span> (perfect positive).
          </p>
          <div className="rounded-[3px] border border-[#b8c7d9] bg-white px-3 py-2 text-[14px] text-[#14181f]">
            r = Σ[(xᵢ − x̄)(yᵢ − ȳ)] / √[Σ(xᵢ − x̄)² · Σ(yᵢ − ȳ)²]
          </div>

          <div className="overflow-x-auto rounded-[4px] border border-[#94a3b8] bg-white">
            <table className="w-full text-left border-collapse text-[13.5px]">
              <caption className="sr-only">
                Interpretation chart for Pearson correlation coefficient r values
              </caption>
              <thead>
                <tr className="bg-[#e3eef9] border-b border-[#94a3b8] text-[#14181f]">
                  <th scope="col" className="py-2 px-3 font-semibold whitespace-nowrap">Value of <em>r</em></th>
                  <th scope="col" className="py-2 px-3 font-semibold">Interpretation</th>
                  <th scope="col" className="py-2 px-3 font-semibold whitespace-nowrap border-l border-[#94a3b8]">Value of <em>r</em></th>
                  <th scope="col" className="py-2 px-3 font-semibold">Interpretation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#cbd5e1] text-[#1f2937]">
                {CHART_ROWS.map((row) => (
                  <tr key={row.posRange}>
                    <td className="py-2 px-3 tabular-nums whitespace-nowrap">{row.posRange}</td>
                    <td className="py-2 px-3">{row.posLabel}</td>
                    <td className="py-2 px-3 tabular-nums whitespace-nowrap border-l border-[#cbd5e1]">{row.negRange}</td>
                    <td className="py-2 px-3">{row.negLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
