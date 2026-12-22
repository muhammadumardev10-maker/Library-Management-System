import { useState } from 'react';
import { FiX, FiInbox } from 'react-icons/fi';
import { toast } from 'react-toastify';

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div><h1>{title}</h1>{subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

const COLORS = {
  active: 'bg-blue-100 text-blue-800', returned: 'bg-green-100 text-green-800', fulfilled: 'bg-green-100 text-green-800', paid: 'bg-green-100 text-green-800', completed: 'bg-green-100 text-green-800',
  overdue: 'bg-red-100 text-red-800', unpaid: 'bg-red-100 text-red-800', pending: 'bg-amber-100 text-amber-800',
};
export const Badge = ({ value }) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${COLORS[value] || 'bg-slate-200 text-slate-700'}`}>{value}</span>;

export const ErrorBox = ({ message }) => (message ? <div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{message}</div> : null);
export const Empty = ({ text = 'No records found.' }) => <div className="py-10 text-center text-slate-400"><FiInbox className="mx-auto mb-2 size-8" />{text}</div>;

/** Table with loading, empty and client-side pagination states. */
export function DataTable({ columns, rows, error, empty, pageSize = 10 }) {
  const [page, setPage] = useState(1);
  if (error) return <ErrorBox message={error} />;
  if (!rows) return <div className="card animate-pulse text-slate-400">Loading…</div>;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  return (
    <div className="card overflow-hidden p-0">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-navy"><tr>{columns.map((c) => <th key={c.label} className="whitespace-nowrap px-3 py-2 font-semibold">{c.label}</th>)}</tr></thead>
          <tbody>
            {rows.slice((current - 1) * pageSize, current * pageSize).map((row, i) => (
              <tr key={row._id || i} className="border-t border-slate-100 hover:bg-slate-50">
                {columns.map((c) => <td key={c.label} className="px-3 py-2 align-middle">{c.render ? c.render(row) : (row[c.key] ?? '—')}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <Empty text={empty} />}
      {pages > 1 && <Pager page={current} pages={pages} onChange={setPage} />}
    </div>
  );
}

export const Pager = ({ page, pages, onChange }) => (
  <div className="flex items-center justify-end gap-2 border-t border-slate-100 p-2 text-sm">
    <button type="button" className="btn-light btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
    <span>Page {page} of {pages}</span>
    <button type="button" className="btn-light btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
  </div>
);

export function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" role="dialog" aria-modal="true" aria-label={title} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} autoFocus><FiX /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ message, onConfirm, onClose }) {
  return (
    <Modal title="Please confirm" onClose={onClose}>
      <p className="mb-4 text-sm">{message}</p>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-light" onClick={onClose}>Cancel</button>
        <button type="button" className="btn-danger" onClick={() => { onClose(); onConfirm(); }}>Confirm</button>
      </div>
    </Modal>
  );
}

export function Field({ field, value, onChange }) {
  const id = `field-${field.name}`;
  const common = { id, className: 'input', required: field.required, value: value ?? '', onChange: (e) => onChange(e.target.value) };
  let control = <input type={field.type || 'text'} {...common} />;
  if (field.type === 'textarea') control = <textarea rows="3" {...common} />;
  if (field.type === 'select') control = <select {...common}><option value="">Select…</option>{field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
  if (field.type === 'multiselect') control = <select multiple size="5" {...common} value={value || []} onChange={(e) => onChange([...e.target.selectedOptions].map((o) => o.value))}>{field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
  return <div className="mb-3"><label htmlFor={id}>{field.label}{field.required && ' *'}</label>{control}</div>;
}

export function FormModal({ title, fields, initial = {}, submitLabel = 'Save', success, onSubmit, onClose }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? (f.type === 'multiselect' ? [] : '')])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      // Optional empty inputs are left out so the server keeps its defaults.
      await onSubmit(Object.fromEntries(Object.entries(values).filter(([, v]) => v !== '')));
      if (success) toast.success(success);
      onClose();
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit}>
        <ErrorBox message={error} />
        {fields.map((f) => <Field key={f.name} field={f} value={values[f.name]} onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))} />)}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-light" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy}>{submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

export const StatCard = ({ label, value, icon: Icon, alert }) => (
  <div className={`card border-t-4 ${alert ? 'border-t-red-500' : 'border-t-accent'}`}>
    <div className="flex items-center justify-between text-xs text-slate-500"><span>{label}</span>{Icon && <Icon />}</div>
    <div className="mt-1 text-2xl font-bold text-navy">{value}</div>
  </div>
);
