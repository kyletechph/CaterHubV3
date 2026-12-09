import { useEffect, useRef, useState } from 'react';
import { msg, run } from '../shared/lib';
import { Submit } from './AuthParts';
// 6-digit code box. autoComplete="one-time-code" lets phones offer the code from the SMS / email automatically.
export function Otp({ title, sentTo, onVerify, onResend, onBack }) {
  const [wait, setWait] = useState(60);
  const busy = useRef(false); // blocks a second submit (double tap or Enter + click) because a code works only once
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  return (
    <form
      onSubmit={run(async (e) => {
        const code = new FormData(e.target).get('code').trim();
        if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code.');
        if (busy.current) return;
        busy.current = true;
        try {
          await onVerify(code);
        } finally {
          busy.current = false;
        }
      })}
    >
      <h2 style={{ fontSize: 20, fontWeight: 500, margin: '8px 0 6px' }}>{title}</h2>
      <p className="mut small" style={{ marginBottom: 18 }}>
        We sent a 6-digit code to <b>{sentTo}</b>.
      </p>
      <div className="field">
        <label className="l" htmlFor="code">
          Verification code
        </label>
        <input id="code" name="code" className="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" autoFocus required />
      </div>
      <Submit>Verify</Submit>
      <p className="small" style={{ marginTop: 18 }}>
        <button
          type="button"
          className="lnk"
          disabled={wait > 0}
          style={{ opacity: wait > 0 ? 0.5 : 1 }}
          onClick={run(async () => {
            await onResend();
            setWait(60);
            msg('New code sent.');
          })}
        >
          {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
        </button>
        {onBack && (
          <button type="button" className="lnk mut" style={{ marginLeft: 16 }} onClick={onBack}>
            Back
          </button>
        )}
      </p>
    </form>
  );
}
