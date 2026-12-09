import { useCallback, useEffect, useMemo, useState } from 'react';
import { textsApi } from '../api/endpoints/index.js';
import { ApiError } from '../api/errors.js';
import { config } from '../config.js';
import { copy, getErrorCopy } from '../copy.js';
import { ModeDial } from '../components/ModeDial.jsx';
import { PitButton } from '../components/ui/PitButton.jsx';
import { PitInput } from '../components/ui/PitInput.jsx';
import { RulerSkeleton } from '../components/RulerSkeleton.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

const MODE_OPTS = config.modes.map((m) => ({ value: m, label: config.modeLabels[m] }));

/**
 * Mirror server NFC + smart quote/dash normalization for live preview.
 * @param {string} raw
 */
export function normalizeTextPreview(raw = '') {
  return raw
    .normalize('NFC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\r\n/g, '\n');
}

export function validateSubmittedText(normalized, mode) {
  const len = normalized.length;
  if (len < config.textRules.minChars || len > config.textRules.maxChars) {
    return `Length must be ${config.textRules.minChars}-${config.textRules.maxChars} characters (currently ${len}).`;
  }
  // Printable ASCII (plus '\n' in CODE mode)
  for (let i = 0; i < len; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code === 10 && mode === 'CODE') continue;
    if (code < 32 || code > 126) {
      return `Non-printable or non-ASCII character at index ${i}.`;
    }
  }
  return '';
}

export default function TextSubmit() {
  const [mode, setMode] = useState('QUOTES');
  const [title, setTitle] = useState('');
  const [rawBody, setRawBody] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const [mine, setMine] = useState({ loading: true, items: [] });

  const loadMine = useCallback(async () => {
    setMine((s) => ({ ...s, loading: true }));
    try {
      const res = await textsApi.listMine();
      setMine({ loading: false, items: res?.items || (Array.isArray(res) ? res : []) });
    } catch {
      setMine({ loading: false, items: [] });
    }
  }, []);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  const normalized = useMemo(() => normalizeTextPreview(rawBody), [rawBody]);
  const len = normalized.length;
  const inRange = len >= config.textRules.minChars && len <= config.textRules.maxChars;
  const gaugePct = Math.min(100, (len / config.textRules.maxChars) * 100);

  async function handleSubmit(e) {
    e.preventDefault();
    setNotice('');
    const errMsg = validateSubmittedText(normalized, mode);
    if (errMsg) {
      setFieldError(errMsg);
      return;
    }

    setFieldError('');
    setBusy(true);
    try {
      await textsApi.submit({ mode, title: title.trim() || undefined, body: normalized });
      setNotice(copy.status.submittedText);
      setRawBody('');
      setTitle('');
      loadMine();
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldError(getErrorCopy(err.code, err.message));
      } else {
        setFieldError(copy.errors.UNKNOWN);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-10 py-6">
      <header className="hairline-b pb-4">
        <span className="font-mono-label text-pending">SCRUTINEERING // TEXT SUBMISSION</span>
        <h1 className="font-display mt-1 text-5xl font-extrabold uppercase">Submit Sector Text</h1>
      </header>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-5 lg:col-span-6">
          <ModeDial label="Text mode" options={MODE_OPTS} value={mode} onChange={setMode} />

          <PitInput
            label="Title / Source (Optional)"
            placeholder="Senna — Suzuka 1989"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="text-body" className="font-mono-label text-pending">
              Text Body (80–400 Printable ASCII Chars)
            </label>
            <textarea
              id="text-body"
              rows={6}
              value={rawBody}
              onChange={(e) => setRawBody(e.target.value)}
              placeholder="Paste or author sector text. Smart quotes and dashes convert automatically."
              className={`w-full border border-hairline border-b-hairline-strong bg-surface-elev p-3.5 font-mono text-sm font-medium text-correct caret-accent placeholder:text-pending focus:border-accent focus:bg-surface focus:outline-none ${
                fieldError ? 'border-error' : ''
              }`}
            />

            {/* Ruler gauge character counter */}
            <div className="mt-1">
              <div className="h-[3px] w-full bg-hairline">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    inRange ? 'bg-accent' : 'bg-error'
                  }`}
                  style={{ width: `${gaugePct}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between font-mono text-[11px]">
                <span className={inRange ? 'text-correct' : 'text-error'}>
                  {len} / {config.textRules.maxChars} chars
                </span>
                <span className="text-pending">MIN {config.textRules.minChars}</span>
              </div>
            </div>

            {fieldError && (
              <span role="alert" className="font-mono text-xs text-error">
                {fieldError}
              </span>
            )}
            {notice && (
              <span role="status" className="border-l-2 border-ok bg-surface px-3 py-2 font-mono text-xs text-ok">
                {notice}
              </span>
            )}
          </div>

          <div>
            <PitButton type="submit" variant="primary" disabled={busy}>
              {busy ? 'Submitting...' : 'Submit for approval'}
            </PitButton>
          </div>
        </form>

        {/* Right live TypingBay preview */}
        <div className="hairline-l flex flex-col gap-3 lg:col-span-6 lg:pl-8">
          <span className="font-mono-label text-pending">
            LIVE COCKPIT PREVIEW (NFC + ASCII NORMALIZED)
          </span>
          <div className="notch-lg typing-no-ligatures min-h-[180px] whitespace-pre-wrap border border-hairline bg-surface p-6 text-xl leading-relaxed text-correct">
            {normalized || <span className="text-pending">Preview renders here...</span>}
          </div>
        </div>
      </div>

      {/* User's submitted texts */}
      <section className="hairline-t pt-6">
        <span className="font-mono-label text-pending">YOUR SUBMISSIONS</span>
        {mine.loading ? (
          <RulerSkeleton rows={3} label="Loading submissions" className="mt-3" />
        ) : mine.items.length === 0 ? (
          <EmptyState title="No submissions yet." className="mt-3" />
        ) : (
          <div className="mt-3 hairline-t">
            {mine.items.map((t) => (
              <div
                key={t.id}
                className="hairline-b flex flex-wrap items-center justify-between gap-4 px-2 py-3 font-mono text-xs"
              >
                <span className="text-correct">{t.title || t.body?.slice(0, 60)}</span>
                <span className="text-pending">
                  {t.mode} · {copy.textStatus[t.status] || t.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
