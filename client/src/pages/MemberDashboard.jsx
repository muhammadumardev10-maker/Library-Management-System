import { Link } from 'react-router-dom';
import { FiAlertTriangle, FiBookmark, FiCreditCard, FiDollarSign, FiRepeat } from 'react-icons/fi';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { DataTable, ErrorBox, PageHeader, StatCard } from '../components/ui';
import { date, money } from '../utils/format';

export default function MemberDashboard() {
  const { user } = useAuth();
  const { data: d, error } = useFetch('/me/summary');
  const ready = d?.reservations.filter((r) => r.notifiedAt) || [];
  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`}><Link className="btn-primary" to="/catalogue-app">Browse books</Link></PageHeader>
      <ErrorBox message={error} />
      {ready.map((r) => <div key={r._id} className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">“{r.book.title}” is available for you. Collect it before {date(r.expiresAt)}.</div>)}
      {d && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard label="Books on loan" value={d.loans.length} icon={FiRepeat} />
            <StatCard label="Overdue" value={d.overdue} icon={FiAlertTriangle} alert={d.overdue > 0} />
            <StatCard label="Reservations" value={d.reservations.length} icon={FiBookmark} />
            <StatCard label="Outstanding fines" value={money(d.outstanding)} icon={FiDollarSign} />
            <StatCard label="Total paid" value={money(d.paid)} icon={FiCreditCard} />
          </div>
          <h2 className="mb-2">Issued books and due dates</h2>
          <DataTable rows={d.loans} empty="You have no books on loan." columns={[{ label: 'Book', render: (l) => l.book?.title }, { label: 'Issued', render: (l) => date(l.issueDate) }, { label: 'Due', render: (l) => <span className={new Date(l.dueDate) < new Date() ? 'font-semibold text-red-700' : ''}>{date(l.dueDate)}</span> }]} />
        </>
      )}
    </>
  );
}
