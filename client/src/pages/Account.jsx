import { useState } from 'react';
import { toast } from 'react-toastify';
import http from '../services/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { ErrorBox, Field, PageHeader } from '../components/ui';

function CardForm({ title, fields, initial = {}, submit, done }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    try { await submit(values); toast.success(done); } catch (err) { setError(err.message); }
  }
  return (
    <form className="card" onSubmit={onSubmit}>
      <h2 className="mb-3">{title}</h2>
      <ErrorBox message={error} />
      {fields.map((f) => <Field key={f.name} field={f} value={values[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />)}
      <button type="submit" className="btn-primary">Save</button>
    </form>
  );
}

export function Profile() {
  const { user, setUser } = useAuth();
  return (
    <>
      <PageHeader title="My Profile" subtitle={`${user.email} · ${user.role}${user.registrationNumber ? ` · ${user.registrationNumber}` : ''}`} />
      <div className="grid gap-4 md:grid-cols-2">
        <CardForm title="Personal details" done="Profile updated" initial={{ name: user.name, phone: user.phone, city: user.address?.city, street: user.address?.street }}
          fields={[{ name: 'name', label: 'Full name', required: true }, { name: 'phone', label: 'Phone' }, { name: 'street', label: 'Street address' }, { name: 'city', label: 'City' }]}
          submit={async ({ street, city, ...v }) => setUser(await http.put('/auth/profile', { ...v, address: { street, city } }))} />
        <CardForm title="Change password" done="Password changed"
          fields={[{ name: 'currentPassword', label: 'Current password', type: 'password', required: true }, { name: 'newPassword', label: 'New password (8+, upper, lower, number)', type: 'password', required: true }]}
          submit={(v) => http.put('/auth/password', v)} />
      </div>
    </>
  );
}

export function Settings() {
  const { data, error } = useFetch('/settings');
  const fields = [['finePerDay', 'Fine per late day (PKR)'], ['borrowLimit', 'Borrowing limit per member'], ['loanDays', 'Loan period (days)'], ['maxRenewals', 'Maximum renewals'], ['holdDays', 'Reservation hold (days)']];
  return (
    <>
      <PageHeader title="Settings" />
      <ErrorBox message={error} />
      {data && <div className="max-w-md"><CardForm title="Library rules" done="Settings saved" initial={data} fields={fields.map(([name, label]) => ({ name, label, type: 'number', required: true }))} submit={(v) => http.put('/settings', v)} /></div>}
    </>
  );
}
