import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { GoogleBtn, OrLine, Password, RolePick, Shell, Submit } from './AuthParts';
import { Otp } from './Otp';
import { useAuth } from '../shared/AuthContext';
import { cleanPhone, emailError, maskPhone, msg, needsPhone, phoneError, run, toE164 } from '../shared/lib';
import { sb } from '../shared/supabase';
import { confirmPhoneCode, firebaseOn, sendPhoneCode } from '../shared/firebase';
import { PRIVACY_VERSION } from '../shared/legal';
// Account creation needs 3 things, in order: details, a code sent to the email, then a code texted to the phone.
// The account is only usable (see AuthContext) once both are confirmed.
export function Signup() {
  const nav = useNavigate(),
    loc = useLocation(),
    [sp] = useSearchParams(),
    { refresh } = useAuth(),
    [role, setRole] = useState(sp.get('role') === 'owner' ? 'Caterer Owner' : 'Customer'),
    [err, setErr] = useState(''),
    [step, setStep] = useState('form'), // form -> email -> phone
    [google, setGoogle] = useState(false),
    [info, setInfo] = useState({ email: '', phone: '', name: '' });
  const sendSms = async (phone) => {
    if (firebaseOn) return sendPhoneCode(toE164(phone)); // free real SMS through Firebase
    const { error } = await sb.auth.updateUser({ phone: toE164(phone) });
    if (error) throw new Error(/already|registered|taken/i.test(error.message) ? 'This phone number is already used by another account.' : error.message);
  };
  // checks the SMS code and returns the updated Supabase user
  const verifyPhone = async (token) => {
    if (!firebaseOn) {
      const { data, error } = await sb.auth.verifyOtp({ phone: toE164(info.phone), token, type: 'phone_change' });
      if (error) throw new Error('That code is wrong or expired.');
      return data.user;
    }
    const idToken = await confirmPhoneCode(token);
    const { error } = await sb.functions.invoke(import.meta.env.VITE_CONFIRM_PHONE_FN || 'confirm-phone', { body: { idToken } });
    if (error) {
      const j = await error.context?.json?.().catch(() => null);
      const st = error.context?.status;
      throw new Error(j?.error || (st === 404 ? 'The confirm-phone function is not deployed in Supabase yet.' : `Could not verify the phone number${st ? ' (HTTP ' + st + ')' : ''}. Check the confirm-phone function logs.`));
    }
    const { data } = await sb.auth.refreshSession();
    return data.user;
  };
  // Pick up where the person stopped (closed the tab, or logged in before finishing verification).
  useEffect(() => {
    (async () => {
      const {
        data: { session },
      } = await sb.auth.getSession();
      const u = session?.user;
      if (needsPhone(u)) {
        const md = u.user_metadata || {};
        setGoogle(u.app_metadata?.provider === 'google');
        if (md.role) setRole(md.role);
        if (md.phone) {
          setInfo({ email: u.email, phone: md.phone });
          setStep('phone-send');
        } else {
          setInfo({ email: u.email, phone: '' }); // came from Google: no phone yet
          setStep('google');
        }
      } else if (u && sp.get('google')) {
        const m = await refresh(); // an existing, finished account signed in with Google
        nav(m?.role === 'Caterer Owner' ? '/owner' : '/caterers', { replace: true });
      } else if (loc.state?.verifyEmail) {
        const email = loc.state.verifyEmail;
        await sb.auth.resend({ type: 'signup', email });
        setInfo({ email, phone: '' });
        setStep('email');
      }
    })().catch(() => {});
  }, []);
  const consentBox = (
    <label className="check" style={{ alignItems: 'flex-start', margin: '2px 0 18px' }}>
          <input type="checkbox" name="consent" required style={{ marginTop: 3, flex: 'none' }} />
          <span className="small">
            I have read the{' '}
            <Link className="lnk" to="/privacy" target="_blank" rel="noopener noreferrer">
              Privacy Notice
            </Link>{' '}
            and I agree that CaterHub may collect, use and store my personal information (name, email, contact number and inquiry details) as
            described.
          </span>
        </label>
  );
  // Back from the SMS screens goes to the email step (already confirmed), and Back from there goes to the sign-up form
  const changeNumber = () => setStep(google ? 'google' : 'email-ok');
  const bar = (
    <div className="steps" aria-hidden="true">
      <i className="on" />
      <i className={step !== 'form' ? 'on' : ''} />
      <i className={step.startsWith('phone') ? 'on' : ''} />
    </div>
  );
  if (step === 'email')
    return (
      <Shell title="Verify your email" sub="Step 2 of 3">
        {bar}
        <Otp
          key="email-otp"
          title="Check your inbox"
          sentTo={info.email}
          onResend={async () => {
            const { error } = await sb.auth.resend({ type: 'signup', email: info.email });
            if (error) throw error;
          }}
          onVerify={async (token) => {
            const { data, error } = await sb.auth.verifyOtp({ email: info.email, token, type: 'signup' });
            let user = data?.user;
            if (error) {
              // a code can be used only once: if a first submit already confirmed the email, carry on instead of showing an error
              const {
                data: { session },
              } = await sb.auth.getSession();
              user = session?.user;
              if (!user?.email_confirmed_at) throw new Error(`That code is wrong or expired. (${error.message})`);
            }
            const phone = info.phone || user?.user_metadata?.phone;
            setInfo({ ...info, phone });
            setStep('phone-send'); // go straight to the SMS screen; the code is sent when the person taps the button
          }}
          onBack={() => setStep('form')}
        />
      </Shell>
    );
  if (step === 'phone-send')
    return (
      <Shell title="Verify your phone" sub="Step 3 of 3">
        {bar}
        <p className="mut small" style={{ marginBottom: 18 }}>
          Your email is confirmed. Verify <b>{maskPhone(toE164(info.phone))}</b> to finish creating your account.
        </p>
        <button
          className="btn block"
          style={{ padding: '14px 22px' }}
          onClick={run(async () => {
            await sendSms(info.phone);
            setStep('phone');
          })}
        >
          Send code by SMS
        </button>
        <p className="small" style={{ marginTop: 18 }}>
          <button type="button" className="lnk mut" onClick={changeNumber}>
            Back
          </button>
        </p>
      </Shell>
    );
  if (step === 'phone')
    return (
      <Shell title="Verify your phone" sub="Step 3 of 3">
        {bar}
        <Otp
          key="phone-otp"
          title="Enter the SMS code"
          sentTo={maskPhone(toE164(info.phone))}
          onResend={() => sendSms(info.phone)}
          onBack={changeNumber}
          onVerify={async (token) => {
            const user = await verifyPhone(token);
            if (user?.app_metadata?.provider === 'google') {
              // saves the chosen role and the verified phone on the profile
              const { error: e2 } = await sb.rpc('complete_google_profile', { p_role: role });
              if (e2) throw new Error('Could not finish your profile: ' + e2.message);
            }
            const m = await refresh();
            msg('Welcome to CaterHub!');
            nav(m?.role === 'Caterer Owner' ? '/owner/pf' : '/caterers');
          }}
        />
      </Shell>
    );
  if (step === 'email-ok')
    return (
      <Shell title="Email confirmed" sub="Step 2 of 3">
        {bar}
        <p className="mut small" style={{ marginBottom: 18 }}>
          Your email <b>{info.email}</b> is already confirmed, so no new code is needed here.
        </p>
        <button className="btn block" style={{ padding: '14px 22px' }} onClick={() => setStep('phone-send')}>
          Continue to SMS
        </button>
        <p className="small" style={{ marginTop: 18 }}>
          <button type="button" className="lnk" onClick={() => setStep('phone-change')}>
            Wrong mobile number? Change it
          </button>
        </p>
        <p className="small" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="lnk mut"
            onClick={run(async () => {
              await sb.auth.signOut(); // back to the sign-up form; the saved account can be finished later by logging in
              await refresh();
              setStep('form');
            })}
          >
            Back
          </button>
        </p>
        <p className="tiny mut" style={{ marginTop: 12 }}>
          Going back signs you out. Your account stays saved, and you can log in later to finish the SMS step.
        </p>
      </Shell>
    );
  if (step === 'phone-change')
    return (
      <Shell title="Change your mobile number" sub="Step 3 of 3">
        {bar}
        <p className="mut small" style={{ marginBottom: 18 }}>
          Your email <b>{info.email}</b> is already confirmed. Enter the mobile number that should get the code.
        </p>
        <form
          onSubmit={run(async (e) => {
            const f = Object.fromEntries(new FormData(e.target));
            setErr('');
            const pe = phoneError(f.phone);
            if (pe) {
              setErr(pe);
              return;
            }
            const { error } = await sb.auth.updateUser({ phone: firebaseOn ? undefined : toE164(f.phone), data: { phone: cleanPhone(f.phone) } });
            if (error) throw new Error(/already|registered|taken/i.test(error.message) ? 'This phone number is already used by another account.' : error.message);
            setInfo({ ...info, phone: cleanPhone(f.phone) });
            try {
              if (firebaseOn) await sendPhoneCode(toE164(f.phone));
              setStep('phone');
            } catch (e2) {
              setStep('phone-send');
              throw e2;
            }
          })}
        >
          <div className="field">
            <label className="l" htmlFor="phone">
              Mobile number *
            </label>
            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxxx" maxLength={16} defaultValue={info.phone} required />
          </div>
          {err && (
            <div className="small" role="alert" style={{ color: '#b3261e', marginBottom: 14 }}>
              {err}
            </div>
          )}
          <Submit>Send code</Submit>
          <p className="small" style={{ marginTop: 18 }}>
            <button type="button" className="lnk mut" onClick={() => setStep('email-ok')}>
              Back
            </button>
          </p>
        </form>
      </Shell>
    );
  if (step === 'google')
    return (
      <Shell title="Almost there" sub="Step 2 of 3">
        {bar}
        <p className="mut small" style={{ marginBottom: 18 }}>
          Signed in with Google as <b>{info.email}</b>. Add your mobile number to finish.
        </p>
        <RolePick v={role} set={setRole} />
        <form
          onSubmit={run(async (e) => {
            const f = Object.fromEntries(new FormData(e.target));
            setErr('');
            if (!f.consent) {
              setErr('Please accept the Privacy Notice to create an account.');
              return;
            }
            const pe = phoneError(f.phone);
            if (pe) {
              setErr(pe);
              return;
            }
            const { error } = await sb.auth.updateUser({
              phone: firebaseOn ? undefined : toE164(f.phone),
              data: {
                phone: cleanPhone(f.phone),
                role,
                requires_phone_otp: true,
                privacy_consent: { version: PRIVACY_VERSION, accepted_at: new Date().toISOString() },
              },
            });
            if (error) throw new Error(/already|registered|taken/i.test(error.message) ? 'This phone number is already used by another account.' : error.message);
            setInfo({ ...info, phone: cleanPhone(f.phone) });
            try {
              if (firebaseOn) await sendPhoneCode(toE164(f.phone));
              setStep('phone');
            } catch (e) {
              setStep('phone-send');
              throw e;
            }
          })}
        >
          <div className="field">
            <label className="l" htmlFor="phone">
              Mobile number *
            </label>
            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxxx" maxLength={16} defaultValue={info.phone} required />
            <div className="hint">We will text you a code. It must be a working mobile number with a SIM that can receive SMS.</div>
          </div>
          {consentBox}
          {err && (
            <div className="small" role="alert" style={{ color: '#b3261e', marginBottom: 14 }}>
              {err}
            </div>
          )}
          <Submit>Send code</Submit>
          <p className="small" style={{ marginTop: 18 }}>
            <button
              type="button"
              className="lnk mut"
              onClick={run(async () => {
                await sb.auth.signOut();
                await refresh();
                setStep('form');
              })}
            >
              Use a different account
            </button>
          </p>
        </form>
      </Shell>
    );
  return (
    <Shell title="Create your account" sub="Find your caterer, or grow your catering business.">
      {bar}
      <RolePick v={role} set={setRole} />
      <GoogleBtn owner={role === 'Caterer Owner'} />
      <OrLine />
      <form
        onSubmit={run(async (e) => {
          const f = Object.fromEntries(new FormData(e.target));
          setErr('');
          if (!f.consent) {
            setErr('Please accept the Privacy Notice to create an account.');
            return;
          }
          const ee = emailError(f.email);
          if (ee) {
            setErr(ee);
            return;
          }
          const pe = phoneError(f.phone); // mobile numbers only: the SMS code must reach a real SIM
          if (pe) {
            setErr(pe);
            return;
          }
          const { data, error } = await sb.auth.signUp({
            email: f.email.trim(),
            password: f.password,
            options: {
              data: {
                name: f.name.trim(),
                phone: cleanPhone(f.phone),
                role,
                requires_phone_otp: true,
                privacy_consent: { version: PRIVACY_VERSION, accepted_at: new Date().toISOString() },
              },
            },
          });
          if (error) {
            if (/registered/i.test(error.message)) {
              setErr('This email is already registered. Use your existing login.');
              return;
            }
            throw error;
          }
          if (data.user?.identities && !data.user.identities.length) {
            setErr('This email is already registered. Use your existing login.');
            return;
          }
          if (data.session) {
            // a session right away means Supabase is not asking for email confirmation
            if (import.meta.env.VITE_DEMO_VERIFY === 'true') {
              // DEMO MODE (local testing only): skip the email code, still ask for the phone code
              setInfo({ email: f.email.trim(), phone: cleanPhone(f.phone), name: f.name.trim() });
              await sendSms(f.phone);
              setStep('phone');
              return;
            }
            await sb.auth.signOut();
            setErr('Email verification is turned off on the server. Turn on "Confirm email" in Supabase → Authentication → Providers → Email.');
            return;
          }
          setInfo({ email: f.email.trim(), phone: cleanPhone(f.phone), name: f.name.trim() });
          setStep('email');
        })}
      >
        <div className="field">
          <label className="l" htmlFor="name">
            Full name *
          </label>
          <input id="name" name="name" autoComplete="name" placeholder="Juan Dela Cruz" defaultValue={info.name} required />
        </div>
        <div className="field">
          <label className="l" htmlFor="email">
            Email *
          </label>
          <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" defaultValue={info.email} required />
          <div className="hint">We will email you a code. Use a real address you can open.</div>
        </div>
        <div className="field">
          <label className="l" htmlFor="phone">
            Mobile number *
          </label>
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="09xx xxx xxxx" maxLength={16} defaultValue={info.phone} required />
          <div className="hint">We will text you a code. It must be a working mobile number with a SIM that can receive SMS.</div>
        </div>
        <Password
          label="Password *"
          name="password"
          minLength={8}
          autoComplete="new-password"
          placeholder="Create a password"
          hint="Use at least 8 characters. Keep your password private."
          required
        />
        {consentBox}
        {err && (
          <div className="small" role="alert" style={{ color: '#b3261e', marginBottom: 14 }}>
            {err}
          </div>
        )}
        <Submit>Continue</Submit>
        <p className="tiny mut" style={{ marginTop: 20 }}>
          Caterer owners continue to business-profile setup after login.
        </p>
        <p className="small" style={{ marginTop: 24 }}>
          <span className="lnk">Already have an account?</span>{' '}
          <Link className="lnk" to="/login" style={{ marginLeft: 4 }}>
            Log in
          </Link>
        </p>
      </form>
    </Shell>
  );
}
