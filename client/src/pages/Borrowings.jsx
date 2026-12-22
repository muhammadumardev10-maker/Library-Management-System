import { useState } from 'react';
import { toast } from 'react-toastify';
import http from '../services/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Badge, ConfirmDialog, DataTable, FormModal, PageHeader } from '../components/ui';
import { date, money } from '../utils/format';

export default function Borrowings() {
  const { isStaff } = useAuth();
  const [status, setStatus] = useState('');
  const loans = useFetch(`/borrowings?status=${status}`);
  const [issuing, setIssuing] = useState(false);
  const [returning, setReturning] = useState(null);
  const members = useFetch(issuing ? '/members' : null);
  const books = useFetch(issuing ? '/books?available=true&limit=100' : null);
  const act = (promise, text) => promise.then((res) => {
    toast.success(res?.fine ? `${text} Late by ${res.fine.daysLate} day(s), fine ${money(res.fine.amount)}` : text);
    loans.reload();
  }).catch((e) => toast.error(e.message));

  return (
    <>
      <PageHeader title={isStaff ? 'Issue & Return' : 'My Borrowings'}>
        <select className="input w-40" aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option><option value="issued">On loan</option><option value="overdue">Overdue</option><option value="returned">Returned</option></select>
        {isStaff && <button type="button" className="btn-primary" onClick={() => setIssuing(true)}>Issue book</button>}
      </PageHeader>
      <DataTable rows={loans.data} error={loans.error} columns={[
        ...(isStaff ? [{ label: 'Member', render: (l) => l.user?.name }] : []),
        { label: 'Book', render: (l) => l.book?.title }, { label: 'Issued', render: (l) => date(l.issueDate) }, { label: 'Due', render: (l) => date(l.dueDate) },
        { label: 'Returned', render: (l) => date(l.returnDate) },
        { label: 'Status', render: (l) => <><Badge value={l.displayStatus} />{l.isOverdue && <div className="text-xs text-red-700">est. {money(l.estimatedFine)}</div>}</> },
        ...(isStaff ? [{ label: 'Actions', render: (l) => l.status === 'issued' && (
          <div className="flex gap-1">
            <button type="button" className="btn-primary btn-sm" onClick={() => setReturning(l)}>Return</button>
            <button type="button" className="btn-light btn-sm" onClick={() => act(http.put(`/borrowings/${l._id}`), 'Loan renewed.')}>Renew</button>
          </div>
        ) }] : []),
      ]} />
      {returning && <ConfirmDialog message={`Return “${returning.book?.title}” from ${returning.user?.name}?`} onClose={() => setReturning(null)} onConfirm={() => act(http.post(`/borrowings/${returning._id}/return`), 'Book returned.')} />}
      {issuing && (
        <FormModal title="Issue book" submitLabel="Issue" success="Book issued" onClose={() => setIssuing(false)}
          fields={[
            { name: 'userId', label: 'Member', type: 'select', required: true, options: (members.data || []).filter((m) => m.isActive).map((m) => ({ value: m._id, label: `${m.name} (${m.activeLoans} on loan)` })) },
            { name: 'bookId', label: 'Book', type: 'select', required: true, options: (books.data?.items || []).map((b) => ({ value: b._id, label: `${b.title} (${b.availableCopies} available)` })) },
            { name: 'dueDate', label: 'Due date (blank = default period)', type: 'date' },
          ]}
          onSubmit={async (v) => { await http.post('/borrowings/issue', v); loans.reload(); }} />
      )}
    </>
  );
}
