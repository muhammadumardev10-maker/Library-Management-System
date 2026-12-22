import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import http from '../services/api';
import { ErrorBox, Field } from '../components/ui';
import { homeFor } from '../utils/format';

function AuthForm({ title, fields, submit, label, children, extra }) {
  const [values, setValues] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function onSubmit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try { await submit(values); } catch (err) { setError(err.message); }
    setBusy(false);
  }
  return (
    <form className="card mx-auto max-w-md p-6" onSubmit={onSubmit}>
      <h1 className="mb-4">{title}</h1>
      <ErrorBox message={error} />
      {fields.map((f) => <Field key={f.name} field={{ required: true, ...f }} value={values[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />)}
      {extra?.(values, setValues)}
      <button type="submit" className="btn-primary w-full" disabled={busy}>{label}</button>
      <div className="mt-3 text-center text-sm">{children}</div>
    </form>
  );
}

const EMAIL = { name: 'email', label: 'Email', type: 'email' };
const HINT = 'Password (8+ characters, upper, lower, number)';

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  return (
    <AuthForm title="Log in" label="Log in" fields={[EMAIL, { name: 'password', label: 'Password', type: 'password' }]}
      submit={async (v) => navigate(homeFor(await login(v)))}>
      <Link className="link" to="/forgot-password">Forgot password?</Link> · <Link className="link" to="/signup">Create an account</Link>
    </AuthForm>
  );
}

export function Signup() {
  const { register } = useAuth();
  const navigate = useNavigate();
  return (
    <AuthForm title="Sign up" label="Create account"
      fields={[{ name: 'name', label: 'Full name' }, EMAIL, { name: 'phone', label: 'Phone number' }, { name: 'password', label: HINT, type: 'password' }, { name: 'confirmPassword', label: 'Confirm password', type: 'password' }]}
      extra={(values, set) => (
        <>
          <p className="mb-2 text-sm text-slate-500">Account type: <strong>Member</strong>. Staff accounts are created by an administrator.</p>
          <label className="mb-3 flex items-center gap-2"><input type="checkbox" required checked={values.acceptTerms || false} onChange={(e) => set((s) => ({ ...s, acceptTerms: e.target.checked }))} />I accept the library terms and conditions</label>
        </>
      )}
      submit={async (v) => navigate(homeFor(await register(v)))}>
      <Link className="link" to="/login">Already registered? Log in</Link>
    </AuthForm>
  );
}

export function ForgotPassword() {
  return (
    <AuthForm title="Forgot password" label="Send reset link" fields={[EMAIL]}
      submit={async (v) => toast.info((await http.post('/auth/forgot-password', v)).message)}>
      <p className="text-slate-500">Without an email service, the link is shown in the server window.</p>
    </AuthForm>
  );
}

export function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();
  return (
    <AuthForm title="Set a new password" label="Reset password" fields={[{ name: 'password', label: HINT, type: 'password' }]}
      submit={async (v) => { toast.success((await http.post('/auth/reset-password', { token, ...v })).message); navigate('/login'); }} />
  );
}
