import { FiAlertTriangle, FiBook, FiBookmark, FiCheckCircle, FiDollarSign, FiRepeat, FiShield, FiUsers } from 'react-icons/fi';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { ErrorBox, PageHeader, StatCard } from '../components/ui';
import { CHART_NAMES, ReportChart } from '../components/Charts';
import { money } from '../utils/format';

export default function Dashboard() {
  const { isAdmin } = useAuth();
  const { data: d, error } = useFetch('/dashboard');
  return (
    <>
      <PageHeader title={isAdmin ? 'Admin Dashboard' : 'Librarian Dashboard'} subtitle="Live figures from MongoDB" />
      <ErrorBox message={error} />
      {d && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <StatCard label="Total books" value={d.totalBooks} icon={FiBook} />
          <StatCard label="Total members" value={d.totalMembers} icon={FiUsers} />
          <StatCard label="Total librarians" value={d.totalLibrarians} icon={FiShield} />
          <StatCard label="Available copies" value={d.availableCopies} icon={FiCheckCircle} />
          <StatCard label="Currently borrowed" value={d.borrowed} icon={FiRepeat} />
          <StatCard label="Overdue books" value={d.overdue} icon={FiAlertTriangle} alert={d.overdue > 0} />
          <StatCard label="Reservations" value={d.totalReservations} icon={FiBookmark} />
          <StatCard label="Outstanding fines" value={money(d.finesOutstanding)} icon={FiDollarSign} />
          <StatCard label="Fines collected" value={money(d.finesCollected)} icon={FiDollarSign} />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">{CHART_NAMES.map((n) => <ReportChart key={n} name={n} />)}</div>
    </>
  );
}
