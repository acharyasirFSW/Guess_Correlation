export interface Point {
  id: string;
  x: number;
  y: number;
}

export type DatasetPattern =
  | 'random'
  | 'positive'
  | 'negative'
  | 'nearZero'
  | 'outlier'
  | 'curved';

export type DifficultyLevel = 'easy' | 'standard' | 'strict';

export interface RegressionStats {
  n: number;
  meanX: number;
  meanY: number;
  sdX: number;
  sdY: number;
  covariance: number;
  r: number;
  rSquared: number;
  slope: number;
  intercept: number;
  valid: boolean;
}

export interface GuessGrade {
  label: string;
  detail: string;
  tier: 'exact' | 'very-close' | 'close' | 'fair' | 'miss';
  streakContinues: boolean;
  absError: number;
  signedError: number;
}

export interface RoundRecord {
  id: string;
  roundNumber: number;
  pattern: DatasetPattern;
  n: number;
  actualR: number;
  guessR: number;
  absError: number;
  tier: GuessGrade['tier'];
  label: string;
  hintsUsed: number;
  points: Point[];
  timestamp: number;
}

export interface DisplaySettings {
  showGrid: boolean;
  showMeans: boolean;
  showRegressionOnReveal: boolean;
  showResidualsOnReveal: boolean;
}

export const DIFFICULTY_TOLERANCE: Record<
  DifficultyLevel,
  { label: string; exact: number; veryClose: number; close: number; fair: number; description: string }
> = {
  easy: {
    label: 'Relaxed',
    exact: 0.04,
    veryClose: 0.1,
    close: 0.18,
    fair: 0.28,
    description: 'Streak holds within ±0.18',
  },
  standard: {
    label: 'Standard',
    exact: 0.02,
    veryClose: 0.06,
    close: 0.12,
    fair: 0.2,
    description: 'Streak holds within ±0.12',
  },
  strict: {
    label: 'Strict',
    exact: 0.01,
    veryClose: 0.03,
    close: 0.07,
    fair: 0.12,
    description: 'Streak holds within ±0.07',
  },
};

export const PATTERN_LABELS: Record<DatasetPattern, string> = {
  random: 'All r (−1 to 1)',
  positive: 'Positive only',
  negative: 'Negative only',
  nearZero: 'Weak / near zero',
  outlier: 'With outlier',
  curved: 'Curved trap',
};

let pointSeq = 1;
export function nextPointId(): string {
  return `pt-${Date.now()}-${pointSeq++}`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function randomNormal(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export function computeRegression(points: Point[]): RegressionStats {
  const n = points.length;
  if (n < 2) {
    return {
      n,
      meanX: n === 1 ? points[0].x : 5,
      meanY: n === 1 ? points[0].y : 5,
      sdX: 0,
      sdY: 0,
      covariance: 0,
      r: 0,
      rSquared: 0,
      slope: 0,
      intercept: n === 1 ? points[0].y : 5,
      valid: false,
    };
  }

  let sumX = 0;
  let sumY = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let ssXX = 0;
  let ssYY = 0;
  let ssXY = 0;
  for (const p of points) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    ssXX += dx * dx;
    ssYY += dy * dy;
    ssXY += dx * dy;
  }

  const sdX = Math.sqrt(ssXX / (n - 1));
  const sdY = Math.sqrt(ssYY / (n - 1));
  const covariance = ssXY / (n - 1);
  const denom = Math.sqrt(ssXX * ssYY);

  if (denom < 1e-10) {
    return {
      n,
      meanX,
      meanY,
      sdX,
      sdY,
      covariance: 0,
      r: 0,
      rSquared: 0,
      slope: 0,
      intercept: meanY,
      valid: false,
    };
  }

  const r = clamp(ssXY / denom, -1, 1);
  const slope = ssXX > 1e-10 ? ssXY / ssXX : 0;
  const intercept = meanY - slope * meanX;

  return {
    n,
    meanX,
    meanY,
    sdX,
    sdY,
    covariance,
    r,
    rSquared: r * r,
    slope,
    intercept,
    valid: true,
  };
}

/**
 * Generates an array of points in [0.6, 9.4] x [0.6, 9.4] whose exact sample
 * Pearson correlation matches targetR via Gram-Schmidt orthogonalization.
 */
export function generateCorrelatedPoints(n: number, targetR: number): Point[] {
  const safeN = clamp(Math.round(n), 5, 120);
  const clampedR = clamp(targetR, -0.995, 0.995);

  const xs: number[] = [];
  const rawYs: number[] = [];

  // Mix slight spread variety so plots look natural rather than identical ovals
  const spreadMode = Math.random();
  for (let i = 0; i < safeN; i++) {
    let x: number;
    if (spreadMode < 0.35) {
      // Uniform-ish spread across horizontal axis
      x = (i + 0.5 + (Math.random() - 0.5) * 0.6) / safeN;
      x = (x - 0.5) * 3.4;
    } else {
      x = clamp(randomNormal(), -2.6, 2.6);
    }
    xs.push(x);
    rawYs.push(randomNormal());
  }

  // Standardize x
  const meanX = xs.reduce((a, b) => a + b, 0) / safeN;
  const xc = xs.map((v) => v - meanX);
  const normX = Math.sqrt(xc.reduce((a, b) => a + b * b, 0)) || 1;
  const xu = xc.map((v) => v / normX);

  // Center rawYs and make orthogonal to xu
  const meanY = rawYs.reduce((a, b) => a + b, 0) / safeN;
  const yc = rawYs.map((v) => v - meanY);
  const dot = yc.reduce((acc, v, i) => acc + v * xu[i], 0);
  const yOrth = yc.map((v, i) => v - dot * xu[i]);
  const normY = Math.sqrt(yOrth.reduce((a, b) => a + b * b, 0)) || 1;
  const yu = yOrth.map((v) => v / normY);

  // Combine so sample correlation is exactly clampedR
  const z = xu.map((xv, i) => clampedR * xv + Math.sqrt(1 - clampedR * clampedR) * yu[i]);

  // Scale both axes nicely into [0.7, 9.3] preserving exact Pearson r
  const minX = Math.min(...xu);
  const maxX = Math.max(...xu);
  const spanX = maxX - minX || 1;

  const minZ = Math.min(...z);
  const maxZ = Math.max(...z);
  const spanZ = maxZ - minZ || 1;

  // Give slightly varied padding for natural visual feel
  const padX = 0.75 + Math.random() * 0.35;
  const padY = 0.75 + Math.random() * 0.35;
  const rangeX = 10 - padX * 2;
  const rangeY = 10 - padY * 2;

  return xu.map((xv, i) => ({
    id: nextPointId(),
    x: Number((padX + ((xv - minX) / spanX) * rangeX).toFixed(2)),
    y: Number((padY + ((z[i] - minZ) / spanZ) * rangeY).toFixed(2)),
  }));
}

export function generateOutlierPoints(n: number): Point[] {
  const baseCount = Math.max(8, n - 1);
  // Base cloud is either weakly correlated or opposite to the outlier pull
  const baseR = (Math.random() < 0.5 ? 1 : -1) * (0.05 + Math.random() * 0.35);
  const base = generateCorrelatedPoints(baseCount, baseR).map((p) => ({
    ...p,
    x: Number((1.0 + (p.x - 0.8) * 0.62).toFixed(2)),
    y: Number((2.2 + (p.y - 0.8) * 0.52).toFixed(2)),
  }));

  const highPositive = Math.random() < 0.5;
  const outlier: Point = {
    id: nextPointId(),
    x: Number((8.5 + Math.random() * 0.8).toFixed(2)),
    y: Number((highPositive ? 8.4 + Math.random() * 0.9 : 0.7 + Math.random() * 0.8).toFixed(2)),
  };

  return [...base, outlier];
}

export function generateCurvedTrapPoints(n: number): Point[] {
  const safeN = clamp(Math.round(n), 10, 80);
  const inverted = Math.random() < 0.5;
  const asym = (Math.random() - 0.5) * 1.1; // Slight shift gives non-zero linear r sometimes
  const pts: Point[] = [];
  for (let i = 0; i < safeN; i++) {
    const t = -1.6 + (3.2 * (i + Math.random() * 0.4)) / safeN;
    const xNorm = clamp((t + 1.8) / 3.6, 0.05, 0.95);
    const quad = (t - asym) * (t - asym) * 0.34 + randomNormal() * 0.07;
    const yNorm = clamp(inverted ? 0.88 - quad : 0.14 + quad, 0.06, 0.94);
    pts.push({
      id: nextPointId(),
      x: Number((0.6 + xNorm * 8.8).toFixed(2)),
      y: Number((0.6 + yNorm * 8.8).toFixed(2)),
    });
  }
  return pts;
}

export function generateRoundPoints(n: number, pattern: DatasetPattern): Point[] {
  switch (pattern) {
    case 'positive': {
      const target = 0.08 + Math.random() * 0.89;
      return generateCorrelatedPoints(n, target);
    }
    case 'negative': {
      const target = -(0.08 + Math.random() * 0.89);
      return generateCorrelatedPoints(n, target);
    }
    case 'nearZero': {
      const target = (Math.random() * 2 - 1) * 0.38;
      return generateCorrelatedPoints(n, target);
    }
    case 'outlier':
      return generateOutlierPoints(n);
    case 'curved':
      return generateCurvedTrapPoints(n);
    case 'random':
    default: {
      // Slightly avoid clustering only at the extremes for balanced practice
      const bucket = Math.random();
      let target: number;
      if (bucket < 0.18) {
        target = (Math.random() * 2 - 1) * 0.25;
      } else if (bucket < 0.62) {
        const mag = 0.25 + Math.random() * 0.5;
        target = Math.random() < 0.5 ? mag : -mag;
      } else {
        const mag = 0.75 + Math.random() * 0.23;
        target = Math.random() < 0.5 ? mag : -mag;
      }
      return generateCorrelatedPoints(n, target);
    }
  }
}

export function gradeGuess(
  guessR: number,
  actualR: number,
  difficulty: DifficultyLevel,
): GuessGrade {
  const signedError = guessR - actualR;
  const absError = Math.abs(signedError);
  const tol = DIFFICULTY_TOLERANCE[difficulty];

  const directionWord =
    absError < 0.005 ? 'right on target' : signedError > 0 ? 'high' : 'low';

  if (absError <= tol.exact) {
    return {
      label: 'Exact match',
      detail: absError < 0.005 ? 'Dead-on estimate.' : `Only ${absError.toFixed(2)} ${directionWord}.`,
      tier: 'exact',
      streakContinues: true,
      absError,
      signedError,
    };
  }
  if (absError <= tol.veryClose) {
    return {
      label: 'Very close',
      detail: `${absError.toFixed(2)} too ${directionWord}.`,
      tier: 'very-close',
      streakContinues: true,
      absError,
      signedError,
    };
  }
  if (absError <= tol.close) {
    return {
      label: 'Close',
      detail: `${absError.toFixed(2)} too ${directionWord}. Streak continues.`,
      tier: 'close',
      streakContinues: true,
      absError,
      signedError,
    };
  }
  if (absError <= tol.fair) {
    return {
      label: 'Good try',
      detail: `${absError.toFixed(2)} too ${directionWord}.`,
      tier: 'fair',
      streakContinues: false,
      absError,
      signedError,
    };
  }
  return {
    label: 'Off target',
    detail: `${absError.toFixed(2)} too ${directionWord}.`,
    tier: 'miss',
    streakContinues: false,
    absError,
    signedError,
  };
}

export interface StrengthOption {
  id: string;
  label: string;
  rangeLabel: string;
}

export const STRENGTH_OPTIONS: StrengthOption[] = [
  { id: 'perfect-pos', label: 'Perfect Positive Correlation', rangeLabel: 'r = 1' },
  { id: 'very-strong-pos', label: 'Very Strong Positive Correlation', rangeLabel: '0.80 ≤ r < 1' },
  { id: 'strong-pos', label: 'Strong Positive Correlation', rangeLabel: '0.60 ≤ r < 0.80' },
  { id: 'moderate-pos', label: 'Moderate Positive Correlation', rangeLabel: '0.40 ≤ r < 0.60' },
  { id: 'weak-pos', label: 'Weak Positive', rangeLabel: '0.20 ≤ r < 0.40' },
  {
    id: 'none-negligible',
    label: 'No Correlation to Very Weak or Negligible',
    rangeLabel: '−0.20 < r < 0.20',
  },
  { id: 'weak-neg', label: 'Weak Negative', rangeLabel: '−0.40 < r ≤ −0.20' },
  { id: 'moderate-neg', label: 'Moderate Negative Correlation', rangeLabel: '−0.60 < r ≤ −0.40' },
  { id: 'strong-neg', label: 'Strong Negative Correlation', rangeLabel: '−0.80 < r ≤ −0.60' },
  { id: 'very-strong-neg', label: 'Very Strong Negative Correlation', rangeLabel: '−1 < r ≤ −0.80' },
  { id: 'perfect-neg', label: 'Perfect Negative Correlation', rangeLabel: 'r = −1' },
];

export function classifyCorrelationStrength(r: number): StrengthOption {
  const eps = 1e-6;
  if (r >= 1 - eps) return STRENGTH_OPTIONS[0];
  if (r >= 0.8) return STRENGTH_OPTIONS[1];
  if (r >= 0.6) return STRENGTH_OPTIONS[2];
  if (r >= 0.4) return STRENGTH_OPTIONS[3];
  if (r >= 0.2) return STRENGTH_OPTIONS[4];
  if (r > -0.2) return STRENGTH_OPTIONS[5];
  if (r > -0.4) return STRENGTH_OPTIONS[6];
  if (r > -0.6) return STRENGTH_OPTIONS[7];
  if (r > -0.8) return STRENGTH_OPTIONS[8];
  if (r > -1 + eps) return STRENGTH_OPTIONS[9];
  return STRENGTH_OPTIONS[10];
}

export function describeStrength(r: number): string {
  return classifyCorrelationStrength(r).label;
}

export function getHintText(r: number, level: number): string {
  const dir =
    Math.abs(r) < 0.08
      ? 'almost flat (very close to 0)'
      : r > 0
        ? 'positive (trends upward left to right)'
        : 'negative (trends downward left to right)';

  if (level === 1) {
    return `Hint 1/3: Direction is ${dir}.`;
  }
  if (level === 2) {
    const strength = describeStrength(r).toLowerCase();
    return `Hint 2/3: ${strength.charAt(0).toUpperCase() + strength.slice(1)}, ${dir}. Mean lines (x̄, ȳ) are now shown.`;
  }
  // Deterministic friendly bracket of width 0.25 around r
  const step = 0.25;
  let low = Math.floor(r / step) * step;
  if (r - low < 0.05) low -= 0.05;
  low = clamp(low, -1, 0.75);
  const high = clamp(low + step + 0.05, -0.7, 1);
  return `Hint 3/3: Actual r lies between ${low.toFixed(2)} and ${high.toFixed(2)}.`;
}

export function formatSignedR(value: number, decimals = 2): string {
  const rounded = Number(value.toFixed(decimals));
  if (Object.is(rounded, -0) || rounded === 0) return (0).toFixed(decimals);
  return rounded.toFixed(decimals);
}

export function parseGuessInput(raw: string): { value: number | null; error: string | null } {
  const cleaned = raw.trim().replace(/−/g, '-');
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '-.') {
    return { value: null, error: 'Enter a number between −1 and 1.' };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    return { value: null, error: 'Invalid number format.' };
  }
  if (num < -1 || num > 1) {
    return { value: null, error: 'r must be between −1.00 and 1.00.' };
  }
  return { value: num, error: null };
}
