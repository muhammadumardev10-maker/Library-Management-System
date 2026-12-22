import { useState } from 'react';
import { toast } from 'react-toastify';
import http from '../services/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Badge, DataTable, FormModal, PageHeader } from '../components/ui';
import { date } from '../utils/format';

export default function Reservations() {
  const { isStaff } = useAuth();
  const [status, setStatus] = useState('');
  const list = useFetch(`/reservations?status=${status}`);
  const [adding, setAdding] = useState(false);
  const members = useFetch(adding ? '/members' : null);
  const books = useFetch(adding ? '/books?limit=100' : null);
  const act = (promise, text) => promise.then(() => { toast.success(text); list.reload(); }).catch((e) => toast.error(e.message));
  return (
    <>
      <PageHeader title={isStaff ? 'Reservations' : 'My Reservations'} subtitle="The oldest pending request is served first">
        <select className="input w-40" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{['pending', 'fulfilled', 'cancelled', 'expired'].map((s) => <option key={s} value={s}>{s}</option>)}</select>
        {isStaff && <button type="button" className="btn-primary" onClick={() => setAdding(true)}>New reservation</button>}
      </PageHeader>
      <DataTable rows={list.data} error={list.error} columns={[
        ...(isStaff ? [{ label: 'Member', render: (r) => r.user?.name }] : []),
        { label: 'Book', render: (r) => r.book?.title }, { label: 'Reserved', render: (r) => date(r.reservedAt) },
        { label: 'Status', render: (r) => <><Badge value={r.status} />{r.status === 'pending' && r.notifiedAt && <div className="text-xs text-green-700">Available until {date(r.expiresAt)}</div>}</> },
        { label: 'Actions', render: (r) => (r.status === 'pending' ? (
          <div className="flex gap-1">
            {isStaff && <button type="button" className="btn-primary btn-sm" onClick={() => act(http.post('/borrowings/issue', { userId: r.user._id, bookId: r.book._id }), 'Book issued')}>Issue</button>}
            <button type="button" className="btn-light btn-sm" onClick={() => act(http.patch(`/reservations/${r._id}/status`, { status: 'cancelled' }), 'Reservation cancelled')}>Cancel</button>
          </div>
        ) : <button type="button" className="btn-danger btn-sm" onClick={() => act(http.delete(`/reservations/${r._id}`), 'Record deleted')}>Delete</button>) },
      ]} />
      {adding && (
        <FormModal title="New reservation" success="Reserved" onClose={() => setAdding(false)}
          fields={[
            { name: 'userId', label: 'Member', type: 'select', required: true, options: (members.data || []).map((m) => ({ value: m._id, label: m.name })) },
            { name: 'bookId', label: 'Book', type: 'select', required: true, options: (books.data?.items || []).map((b) => ({ value: b._id, label: b.title })) },
          ]}
          onSubmit={async (v) => { await http.post('/reservations', v); list.reload(); }} />
      )}
    </>
  );
}
