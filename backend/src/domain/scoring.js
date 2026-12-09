/**
 * Pure D7 scoring formulas.
 * Stores raw floats internally; API presentation rounds netWpm (int) and accuracy (1 decimal).
 */

export function scoreEngineResult(engineResult, elapsedOverrideMs = null) {
  const finishT = engineResult.finished
    ? engineResult.finishT
    : elapsedOverrideMs ?? engineResult.lastKeyMs ?? 0;

  if (!finishT || finishT <= 0 || engineResult.totalKeystrokes <= 0) {
    return {
      dnf: !engineResult.finished,
      typedChars: engineResult.buffer.length,
      uncorrectedErrors: engineResult.uncorrectedErrors,
      totalKeystrokes: engineResult.totalKeystrokes,
      correctKeystrokes: engineResult.correctKeystrokes,
      errorKeystrokes: engineResult.errorKeystrokes,
      backspaces: engineResult.backspaces,
      finishT: Math.max(0, Number(finishT) || 0),
      grossWpm: 0,
      netWpm: 0,
      accuracy: engineResult.totalKeystrokes === 0 ? 0 : 100,
      displayNetWpm: 0,
      displayAccuracy: 0,
    };
  }

  const minutes = finishT / 60_000;
  const typedChars = engineResult.buffer.length;
  const grossWpm = (typedChars / 5) / minutes;
  const netWpm = Math.max(0, grossWpm - engineResult.uncorrectedErrors / minutes);
  const accuracy = (engineResult.correctKeystrokes / engineResult.totalKeystrokes) * 100;

  return {
    dnf: !engineResult.finished,
    typedChars,
    uncorrectedErrors: engineResult.uncorrectedErrors,
    totalKeystrokes: engineResult.totalKeystrokes,
    correctKeystrokes: engineResult.correctKeystrokes,
    errorKeystrokes: engineResult.errorKeystrokes,
    backspaces: engineResult.backspaces,
    finishT,
    grossWpm,
    netWpm,
    accuracy,
    displayNetWpm: Math.round(netWpm),
    displayAccuracy: Math.round(accuracy * 10) / 10,
  };
}
