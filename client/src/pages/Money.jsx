import { useState } from 'react';
import { toast } from 'react-toastify';
import http from '../services/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Badge, DataTable, FormModal, PageHeader } from '../components/ui';
import { date, money } from '../utils/format';

const METHODS = [{ value: 'cash', label: 'Cash' }, { value: 'bank_transfer', label: 'Bank transfer' }, { value: 'other', label: 'Other' }];
const balance = (f) => f.amount - f.paidAmount;

function PaymentForm({ fines, fine, onDone, onClose }) {
  const options = fines.filter((f) => f.status === 'unpaid').map((f) => ({ value: f._id, label: `${f.user?.name}: ${f.reason}, due ${money(balance(f))}` }));
  return (
    <FormModal title="Record payment" success="Payment recorded" initial={{ fineId: fine?._id, method: 'cash' }} onClose={onClose}
      fields={[{ name: 'fineId', label: 'Member and fine', type: 'select', options, required: true }, { name: 'amount', label: 'Amount (PKR)', type: 'number', required: true }, { name: 'method', label: 'Method', type: 'select', options: METHODS, required: true }, { name: 'reference', label: 'Payment reference' }]}
      onSubmit={async (v) => { await http.post('/payments', v); onDone(); }} />
  );
}

export function Fines() {
  const { isStaff, isAdmin } = useAuth();
  const fines = useFetch('/fines');
  const [modal, setModal] = useState(null);
  const members = useFetch(modal?.type === 'add' ? '/members' : null);
  const act = (promise, text) => promise.then(() => { toast.success(text); fines.reload(); }).catch((e) => toast.error(e.message));
  const outstanding = (fines.data || []).filter((f) => f.status === 'unpaid').reduce((a, f) => a + balance(f), 0);
  return (
    <>
      <PageHeader title={isStaff ? 'Fines' : 'My Fines'} subtitle={`Outstanding: ${money(outstanding)}`}>
        {isStaff && <button type="button" className="btn-primary" onClick={() => setModal({ type: 'add' })}>Add fine</button>}
      </PageHeader>
      <DataTable rows={fines.data} error={fines.error} columns={[
        ...(isStaff ? [{ label: 'Member', render: (f) => f.user?.name }] : []),
        { label: 'Reason', key: 'reason' }, { label: 'Book', render: (f) => f.borrowing?.book?.title || '—' }, { label: 'Days late', key: 'daysLate' },
        { label: 'Amount', render: (f) => money(f.amount) }, { label: 'Paid', render: (f) => money(f.paidAmount) }, { label: 'Created', render: (f) => date(f.createdAt) },
        { label: 'Status', render: (f) => <Badge value={f.status} /> },
        ...(isStaff ? [{ label: 'Actions', render: (f) => f.status === 'unpaid' && (
          <div className="flex gap-1">
            <button type="button" className="btn-primary btn-sm" onClick={() => setModal({ type: 'pay', fine: f })}>Pay</button>
            <button type="button" className="btn-light btn-sm" onClick={() => setModal({ type: 'edit', fine: f })}>Edit</button>
            <button type="button" className="btn-light btn-sm" onClick={() => act(http.put(`/fines/${f._id}`, { status: 'waived' }), 'Fine waived')}>Waive</button>
            {isAdmin && f.paidAmount === 0 && <button type="button" className="btn-danger btn-sm" onClick={() => act(http.delete(`/fines/${f._id}`), 'Fine deleted')}>Delete</button>}
          </div>
        ) }] : []),
      ]} />
      {modal?.type === 'pay' && <PaymentForm fines={fines.data} fine={modal.fine} onDone={fines.reload} onClose={() => setModal(null)} />}
      {modal?.type === 'add' && (
        <FormModal title="Add fine" success="Fine added" onClose={() => setModal(null)}
          fields={[{ name: 'userId', label: 'Member', type: 'select', required: true, options: (members.data || []).map((m) => ({ value: m._id, label: m.name })) }, { name: 'reason', label: 'Reason', type: 'select', required: true, options: ['damage', 'lost', 'other'].map((m) => ({ value: m, label: m })) }, { name: 'amount', label: 'Amount (PKR)', type: 'number', required: true }]}
          onSubmit={async (v) => { await http.post('/fines', v); fines.reload(); }} />
      )}
      {modal?.type === 'edit' && <FormModal title="Edit fine" success="Fine updated" initial={modal.fine} fields={[{ name: 'amount', label: 'Amount (PKR)', type: 'number', required: true }]} onClose={() => setModal(null)} onSubmit={async (v) => { await http.put(`/fines/${modal.fine._id}`, v); fines.reload(); }} />}
    </>
  );
}

export function Payments() {
  const { isStaff } = useAuth();
  const payments = useFetch('/payments');
  const [adding, setAdding] = useState(false);
  const fines = useFetch(adding ? '/fines?status=unpaid' : null);
  return (
    <>
      <PageHeader title={isStaff ? 'Payments' : 'My Payments'} subtitle="Payments are recorded only; there is no online gateway">
        {isStaff && <button type="button" className="btn-primary" onClick={() => setAdding(true)}>Record payment</button>}
      </PageHeader>
      <DataTable rows={payments.data} error={payments.error} columns={[
        ...(isStaff ? [{ label: 'Member', render: (p) => p.user?.name }] : []),
        { label: 'Amount', render: (p) => money(p.amount) }, { label: 'Method', render: (p) => p.method.replace('_', ' ') }, { label: 'Reference', key: 'reference' },
        { label: 'Date', render: (p) => date(p.paidAt) }, { label: 'Status', render: (p) => <Badge value={p.status} /> },
      ]} />
      {adding && fines.data && <PaymentForm fines={fines.data} onDone={payments.reload} onClose={() => setAdding(false)} />}
    </>
  );
}
