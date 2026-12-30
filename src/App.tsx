import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, XCircle } from 'lucide-react';
import { AboutHelp } from './components/AboutHelp';
import { CorrelationScale } from './components/CorrelationScale';
import { ScatterPlot } from './components/ScatterPlot';
import {
  classifyCorrelationStrength,
  computeRegression,
  DatasetPattern,
  DIFFICULTY_TOLERANCE,
  DifficultyLevel,
  formatSignedR,
  generateRoundPoints,
  gradeGuess,
  GuessGrade,
  parseGuessInput,
  PATTERN_LABELS,
  Point,
  STRENGTH_OPTIONS,
} from './utils/stats';

const STORAGE_KEY = 'correlation_calc_state_v1';

interface SavedStats {
  rounds: number;
  totalError: number;
  currentStreak: number;
  bestStreak: number;
  pattern: DatasetPattern;
  sampleSize: number;
  difficulty: DifficultyLevel;
}

function loadSavedStats(): SavedStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        rounds: 0,
        totalError: 0,
        currentStreak: 0,
        bestStreak: 0,
        pattern: 'random',
        sampleSize: 25,
        difficulty: 'standard',
      };
    }
    const parsed = JSON.parse(raw) as Partial<
      SavedStats & { history?: Array<{ absError: number }> }
    >;
    const legacyHistory = Array.isArray(parsed.history) ? parsed.history : [];
    const rounds =
      typeof parsed.rounds === 'number' ? parsed.rounds : legacyHistory.length;
    const totalError =
      typeof parsed.totalError === 'number'
        ? parsed.totalError
        : legacyHistory.reduce((sum, r) => sum + (Number(r.absError) || 0), 0);

    return {
      rounds,
      totalError,
      currentStreak: typeof parsed.currentStreak === 'number' ? parsed.currentStreak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      pattern:
        parsed.pattern && parsed.pattern in PATTERN_LABELS ? parsed.pattern : 'random',
      sampleSize:
        typeof parsed.sampleSize === 'number' && [15, 25, 40, 60].includes(parsed.sampleSize)
          ? parsed.sampleSize
          : 25,
      difficulty:
        parsed.difficulty && parsed.difficulty in DIFFICULTY_TOLERANCE
          ? parsed.difficulty
          : 'standard',
    };
  } catch {
    return {
      rounds: 0,
      totalError: 0,
      currentStreak: 0,
      bestStreak: 0,
      pattern: 'random',
      sampleSize: 25,
      difficulty: 'standard',
    };
  }
}

export default function App() {
  const initial = useMemo(() => loadSavedStats(), []);

  const [pattern, setPattern] = useState<DatasetPattern>(initial.pattern);
  const [sampleSize, setSampleSize] = useState<number>(initial.sampleSize);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initial.difficulty);

  const [rounds, setRounds] = useState<number>(initial.rounds);
  const [totalError, setTotalError] = useState<number>(initial.totalError);
  const [currentStreak, setCurrentStreak] = useState<number>(initial.currentStreak);
  const [bestStreak, setBestStreak] = useState<number>(initial.bestStreak);

  const [points, setPoints] = useState<Point[]>(() =>
    generateRoundPoints(initial.sampleSize, initial.pattern),
  );
  const [inputValue, setInputValue] = useState<string>('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [checked, setChecked] = useState<boolean>(false);
  const [grade, setGrade] = useState<GuessGrade | null>(null);
  const [submittedGuess, setSubmittedGuess] = useState<number | null>(null);
  const [selectedStrength, setSelectedStrength] = useState<string>('');
  const [showResiduals, setShowResiduals] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');

  const inputRef = useRef<HTMLInputElement | null>(null);

  const stats = useMemo(() => computeRegression(points), [points]);

  useEffect(() => {
    try {
      const payload: SavedStats = {
        rounds,
        totalError,
        currentStreak,
        bestStreak,
        pattern,
        sampleSize,
        difficulty,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [rounds, totalError, currentStreak, bestStreak, pattern, sampleSize, difficulty]);

  const parsedInput = useMemo(() => {
    if (!inputValue.trim()) return null;
    return parseGuessInput(inputValue).value;
  }, [inputValue]);

  const startNewRound = useCallback(
    (nextN: number = sampleSize, nextPattern: DatasetPattern = pattern) => {
      setPoints(generateRoundPoints(nextN, nextPattern));
      setInputValue('');
      setInputError(null);
      setChecked(false);
      setGrade(null);
      setSubmittedGuess(null);
      setSelectedStrength('');
      setShowResiduals(false);
      setStatusMessage(
        `New scatter plot loaded with ${nextN} points, pattern ${PATTERN_LABELS[nextPattern]}.`,
      );
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [sampleSize, pattern],
  );

  const sanitizeAndSetInput = useCallback((nextRaw: string) => {
    setInputError(null);
    const normalized = nextRaw.replace(/−/g, '-');
    if (normalized === '' || normalized === '-' || /^-?\d*\.?\d{0,4}$/.test(normalized)) {
      setInputValue(normalized);
    }
  }, []);

  const handleCheck = useCallback(() => {
    const res = parseGuessInput(inputValue);
    if (res.value === null) {
      const msg = res.error ?? 'Enter a value between −1 and 1.';
      setInputError(msg);
      setStatusMessage(`Invalid input: ${msg}`);
      inputRef.current?.focus();
      return;
    }

    const g = gradeGuess(res.value, stats.r, difficulty);
    const actualStrength = classifyCorrelationStrength(stats.r);
    const nextStreak = g.streakContinues ? currentStreak + 1 : 0;

    setInputError(null);
    setSubmittedGuess(res.value);
    setGrade(g);
    setChecked(true);
    setRounds((r) => r + 1);
    setTotalError((e) => e + g.absError);
    setCurrentStreak(nextStreak);
    setBestStreak((b) => Math.max(b, nextStreak));

    let strengthMsg = `Strength is ${actualStrength.label}.`;
    if (selectedStrength !== '') {
      strengthMsg =
        selectedStrength === actualStrength.id
          ? `Strength correct: ${actualStrength.label}.`
          : `Strength mismatch. Actual strength is ${actualStrength.label}.`;
    }
    setStatusMessage(
      `${g.label}. Actual r is ${formatSignedR(stats.r, 2)}, Error ${g.absError.toFixed(2)}. ${strengthMsg}`,
    );
  }, [inputValue, stats.r, difficulty, currentStreak, selectedStrength]);

  const handleSubmitOrNext = useCallback(() => {
    if (checked) {
      startNewRound();
    } else {
      handleCheck();
    }
  }, [checked, startNewRound, handleCheck]);

  const handlePatternChange = (next: DatasetPattern) => {
    setPattern(next);
    startNewRound(sampleSize, next);
  };

  const handleSampleSizeChange = (nextN: number) => {
    setSampleSize(nextN);
    startNewRound(nextN, pattern);
  };

  const meanError = rounds > 0 ? totalError / rounds : null;
  const actualStrength = classifyCorrelationStrength(stats.r);
  const strengthCorrect =
    checked && selectedStrength !== '' && selectedStrength === actualStrength.id;
  const strengthWrong =
    checked && selectedStrength !== '' && selectedStrength !== actualStrength.id;

  const feedbackIcon = () => {
    if (!grade) return null;
    if (grade.tier === 'exact' || grade.tier === 'very-close' || grade.tier === 'close') {
      return <CheckCircle2 className="w-[18px] h-[18px] text-[#0f5c55] shrink-0" aria-hidden="true" />;
    }
    if (grade.tier === 'fair') {
      return <CircleAlert className="w-[18px] h-[18px] text-[#92400e] shrink-0" aria-hidden="true" />;
    }
    return <XCircle className="w-[18px] h-[18px] text-[#991b1b] shrink-0" aria-hidden="true" />;
  };

  const plotSummary = checked
    ? `Scatter plot with ${points.length} points. Actual Pearson r is ${formatSignedR(stats.r, 3)}, R squared is ${stats.rSquared.toFixed(3)}, ${actualStrength.label}. Regression line displayed.`
    : `Scatter plot with ${points.length} points, pattern ${PATTERN_LABELS[pattern]}. Estimate the linear correlation coefficient r between minus 1 and 1.`;

  return (
    <div className="min-h-screen w-full bg-[#e8f1fa] flex flex-col items-center justify-center px-3 py-5 sm:px-6 sm:py-8">
      <a href="#r-guess-input" className="skip-link">
        Skip to correlation estimate input
      </a>

      {/* Visually hidden polite announcement region for screen readers */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      <main
        id="main-content"
        className="w-full max-w-[940px] rounded-[10px] border-[1.5px] border-[#3d4854] bg-white px-4 py-5 sm:px-7 sm:py-6 shadow-[0_2px_14px_rgba(15,23,42,0.06)]"
      >
        {/* Title row */}
        <header className="mb-3.5">
          <h1 className="text-[28px] sm:text-[33px] font-extrabold tracking-[-0.02em] text-[#14181f] leading-tight">
            Guess Correlation Coefficient r
          </h1>
        </header>

        {/* Stats summary bar */}
        <section
          className="flex flex-wrap items-center gap-x-6 gap-y-1.5 bg-[#eef4fb] border-y border-[#b8c7d9] px-4 py-2.5 mb-5 text-[15px] text-[#1f2937] tabular-nums"
          aria-label="Session score summary"
        >
          <span>
            Rounds <strong className="font-semibold text-[#14181f] ml-1">{rounds}</strong>
          </span>
          <span>
            Streak <strong className="font-semibold text-[#14181f] ml-1">{currentStreak}</strong>
          </span>
          <span>
            Best <strong className="font-semibold text-[#14181f] ml-1">{bestStreak}</strong>
          </span>
          <span>
            Avg Error{' '}
            <strong className="font-semibold text-[#14181f] ml-1">
              {meanError !== null ? meanError.toFixed(2) : '—'}
            </strong>
          </span>
        </section>

        {/* Main Guess & Check layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.22fr_1fr] gap-6 items-stretch">
          {/* Left: Scatter Plot */}
          <section aria-label="Scatter plot display">
            <ScatterPlot
              points={points}
              stats={stats}
              showGrid={true}
              showMeans={false}
              showRegression={checked}
              showResiduals={checked && showResiduals}
              ariaDescription={plotSummary}
              caption={
                checked
                  ? `Actual Pearson r = ${formatSignedR(stats.r, 3)} · R² = ${stats.rSquared.toFixed(3)}`
                  : `${PATTERN_LABELS[pattern]} · Hover any point to read coordinates.`
              }
            />
          </section>

          {/* Right: Guess input, Strength dropdown, result readout, slider & Check/New actions */}
          <section
            aria-label="Correlation estimate controls"
            className="flex flex-col justify-between gap-5"
          >
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="r-guess-input"
                    className="text-[16px] font-bold text-[#14181f]"
                  >
                    Estimate r (−1 to 1)
                  </label>
                  <span className="text-[14px] text-[#334155] whitespace-nowrap">
                    {DIFFICULTY_TOLERANCE[difficulty].label} ±{DIFFICULTY_TOLERANCE[difficulty].close.toFixed(2)}
                  </span>
                </div>

                {/* Primary white bordered input box */}
                <div className="relative">
                  <span
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[17px] text-[#334155]"
                    aria-hidden="true"
                  >
                    r =
                  </span>
                  <input
                    ref={inputRef}
                    id="r-guess-input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={inputValue}
                    readOnly={checked}
                    placeholder="0.00"
                    onChange={(e) => sanitizeAndSetInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSubmitOrNext();
                      } else if (e.key === 'Escape' && !checked) {
                        e.preventDefault();
                        setInputValue('');
                        setInputError(null);
                      }
                    }}
                    aria-invalid={Boolean(inputError)}
                    aria-describedby={inputError ? 'r-feedback-box' : 'r-input-helper'}
                    className={`w-full h-[54px] pl-12 pr-3.5 rounded-[4px] border-[1.5px] text-right text-[26px] font-medium tabular-nums transition-colors placeholder:text-[#526071] ${
                      inputError
                        ? 'border-[#991b1b] bg-[#fef2f2] text-[#14181f]'
                        : checked
                          ? 'border-[#3d4854] bg-[#f4f7fb] text-[#1f2937]'
                          : 'border-[#3d4854] bg-white text-[#14181f] focus:border-[#004f8c]'
                    }`}
                  />
                </div>
                <span id="r-input-helper" className="sr-only">
                  Enter a decimal value between minus 1.00 and 1.00, or use the slider below. Press Enter to check your guess.
                </span>
              </div>

              {/* Horizontal Strength of the correlation box directly below r value */}
              <div className="rounded-[4px] border-[1.5px] border-[#3d4854] bg-white px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
                <label
                  htmlFor="strength-select"
                  className="text-[15px] font-semibold text-[#14181f] whitespace-nowrap shrink-0"
                >
                  Strength of the correlation
                </label>
                <select
                  id="strength-select"
                  value={selectedStrength}
                  disabled={checked}
                  onChange={(e) => setSelectedStrength(e.target.value)}
                  className="w-full min-w-0 flex-1 h-[40px] rounded-[4px] border border-[#5b6775] bg-white px-2.5 text-[14.5px] text-[#14181f] disabled:bg-[#eef2f6] disabled:text-[#1f2937]"
                >
                  <option value="">Select strength...</option>
                  {STRENGTH_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Soft light blue-gray feedback/result readout box */}
              <div
                id="r-feedback-box"
                className="min-h-[66px] rounded-[4px] border border-[#b8c7d9] bg-[#eef4fb] px-3.5 py-2.5 flex flex-col justify-center"
                role={inputError ? 'alert' : 'status'}
                aria-live="polite"
              >
                {inputError ? (
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-[#991b1b]">
                    <CircleAlert className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
                    <span>{inputError}</span>
                  </div>
                ) : checked && grade ? (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[15.5px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#14181f]">
                        {feedbackIcon()}
                        {grade.label}
                      </span>
                      <span className="text-[15px] tabular-nums text-[#14181f]">
                        Actual <strong>{formatSignedR(stats.r, 2)}</strong>
                        <span className="mx-1.5 text-[#526071]" aria-hidden="true">·</span>
                        Error {grade.absError.toFixed(2)}
                      </span>
                    </div>
                    <div className="text-[14px] text-[#334155]">
                      {grade.detail} Exact r ={' '}
                      <span className="tabular-nums font-medium">{formatSignedR(stats.r, 3)}</span>
                    </div>
                    <div className="pt-1.5 border-t border-[#c4d2e2] flex items-start gap-1.5 text-[14px] text-[#14181f]">
                      {strengthCorrect ? (
                        <>
                          <CheckCircle2 className="w-[17px] h-[17px] text-[#0f5c55] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            Strength correct: <strong>{actualStrength.label}</strong>
                          </span>
                        </>
                      ) : strengthWrong ? (
                        <>
                          <XCircle className="w-[17px] h-[17px] text-[#991b1b] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            Strength mismatch. Actual: <strong>{actualStrength.label}</strong>
                          </span>
                        </>
                      ) : (
                        <span>
                          Strength: <strong>{actualStrength.label}</strong> ({actualStrength.rangeLabel})
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[14px] text-[#334155]">
                    <span>Enter a value or drag the slider below.</span>
                    <span className="tabular-nums whitespace-nowrap font-medium">−1.00 to 1.00</span>
                  </div>
                )}
              </div>

              {/* Interactive −1 to +1 slider & post-check comparison bar */}
              <div className="pt-1">
                <CorrelationScale
                  guessValue={checked ? submittedGuess : parsedInput}
                  actualValue={checked ? stats.r : null}
                  checked={checked}
                  onChangeGuess={(val) => {
                    setInputError(null);
                    setInputValue(formatSignedR(val, 2));
                  }}
                />
              </div>

              {/* Primary action buttons */}
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleSubmitOrNext}
                  className="calc-key-primary h-[48px] text-[17px] font-semibold cursor-pointer whitespace-nowrap"
                >
                  {checked ? 'Next Plot' : 'Check Guess'}
                </button>
                <button
                  type="button"
                  onClick={() => startNewRound()}
                  className="calc-key h-[48px] bg-[#eef2f6] hover:bg-[#dfe6ee] text-[16px] font-medium text-[#14181f] cursor-pointer whitespace-nowrap"
                >
                  New Plot
                </button>
              </div>
              {checked && (
                <label className="inline-flex items-center gap-2.5 min-h-[40px] text-[14px] text-[#1f2937] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showResiduals}
                    onChange={(e) => setShowResiduals(e.target.checked)}
                    className="accent-[#004f8c] w-4 h-4"
                  />
                  Show residual segments
                </label>
              )}
            </div>

            {/* Clean inline plot options */}
            <fieldset className="pt-3.5 border-t border-[#cbd5e1] grid grid-cols-3 gap-2.5 text-[14px]">
              <legend className="sr-only">Scatter plot generation settings</legend>
              <label className="flex flex-col gap-1">
                <span className="text-[#334155] font-medium">Pattern</span>
                <select
                  value={pattern}
                  onChange={(e) => handlePatternChange(e.target.value as DatasetPattern)}
                  className="h-[42px] rounded-[4px] border border-[#5b6775] bg-white px-2 text-[14px] text-[#14181f]"
                >
                  {(Object.keys(PATTERN_LABELS) as DatasetPattern[]).map((key) => (
                    <option key={key} value={key}>
                      {PATTERN_LABELS[key]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[#334155] font-medium">Points (n)</span>
                <select
                  value={sampleSize}
                  onChange={(e) => handleSampleSizeChange(Number(e.target.value))}
                  className="h-[42px] rounded-[4px] border border-[#5b6775] bg-white px-2 text-[14px] tabular-nums text-[#14181f]"
                >
                  {[15, 25, 40, 60].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[#334155] font-medium">Tolerance</span>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="h-[42px] rounded-[4px] border border-[#5b6775] bg-white px-2 text-[14px] text-[#14181f]"
                >
                  {(Object.keys(DIFFICULTY_TOLERANCE) as DifficultyLevel[]).map((diff) => (
                    <option key={diff} value={diff}>
                      {DIFFICULTY_TOLERANCE[diff].label}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>
          </section>
        </div>

        {/* Collapsible bottom help bar */}
        <AboutHelp />
      </main>
    </div>
  );
}
