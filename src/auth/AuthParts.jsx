import { useState } from 'react';
import { Arrow } from '../shared/Icons';
import { run } from '../shared/lib';
import { sb } from '../shared/supabase';
export const RolePick = ({ v, set }) => (
  <div className="role-pick" role="radiogroup" aria-label="Account type">
    {[
      ['Customer', 'Customer', 'Find catering for an event'],
      ['Caterer Owner', 'Caterer owner', 'Manage one catering business'],
    ].map(([k, t, d]) => (
      <button key={k} type="button" role="radio" aria-checked={v === k} className={'role' + (v === k ? ' on' : '')} onClick={() => set(k)}>
        <b>{t}</b>
        <span>{d}</span>
      </button>
    ))}
  </div>
);
export const Password = ({ label, hint, ...p }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label className="l" htmlFor={p.name}>
        {label}
      </label>
      <div className="pwd">
        <input id={p.name} {...p} type={show ? 'text' : 'password'} />
        <button type="button" className="show" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
};
export const Submit = ({ children }) => (
  <button className="btn block" style={{ padding: '14px 22px' }}>
    {children} <Arrow />
  </button>
);
export const Shell = ({ title, sub, children }) => (
  <div className="auth">
    <aside className="auth-side">
      <h2>
        A little less planning.
        <br />A lot more celebrating.
      </h2>
      <p className="mut" style={{ marginTop: 18 }}>
        Your next event starts with the right people.
      </p>
      <img src="/images/auth-side.jpg" alt="A table of local dishes" />
      <p className="mut">
        Discover local menus. Keep every inquiry together.
        <br />
        Finalize your event directly with your caterer.
      </p>
      <div className="foot-t">Made for gatherings in Calbayog City</div>
    </aside>
    <main className="auth-main">
      <h1>{title}</h1>
      <p className="mut">{sub}</p>
      {children}
    </main>
  </div>
);
// Google already verified the person's email, so no email code is needed after this button.
export const GoogleBtn = ({ owner }) => (
  <button
    type="button"
    className="btn google block"
    style={{ padding: '13px 22px', marginTop: 14 }}
    onClick={run(async () => {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin + '/signup?google=1' + (owner ? '&role=owner' : '') },
      });
      if (error) throw error;
    })}
  >
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" style={{ marginRight: 10 }}>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
    Continue with Google
  </button>
);
export const OrLine = ({ children = 'or use email' }) => <div className="or">{children}</div>;
