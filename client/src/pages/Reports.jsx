import { useState } from 'react';
import useFetch from '../hooks/useFetch';
import { DataTable, PageHeader } from '../components/ui';
import { CHART_NAMES, ReportChart } from '../components/Charts';
import { words } from '../utils/format';

const REPORTS = ['mostBorrowedBooks', 'monthlyBorrowing', 'categoryDistribution', 'topActiveMembers', 'fineCollection', 'overdueBooks', 'fineByMonth'];
const QUERIES = ['searchByTitle', 'searchByAuthor', 'booksByCategory', 'availableBooks', 'overdueRecords', 'membersWithOutstandingFines', 'mostBorrowedBooks', 'mostActiveMembers', 'booksByYearRange', 'membersNeverBorrowed', 'membersWithMultipleActiveLoans', 'busiestCategories'];

const show = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v) ? v.slice(0, 10) : String(v ?? '—'));
const columns = (rows) => Object.keys(rows?.[0] || { result: '' }).filter((k) => !['_id', '__v'].includes(k)).map((k) => ({ label: words(k), render: (r) => show(r[k]) }));

function Section({ title, base, names }) {
  const [name, setName] = useState(names[0]);
  const { data, error } = useFetch(`/${base}/${name}`);
  return (
    <section className="mb-6">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2>{title}</h2>
        <select className="input w-72" aria-label={title} value={name} onChange={(e) => setName(e.target.value)}>{names.map((n) => <option key={n} value={n}>{words(n)}</option>)}</select>
      </div>
      <DataTable key={name} rows={data?.rows} error={error} columns={columns(data?.rows)} />
    </section>
  );
}

export default function Reports() {
  return (
    <>
      <PageHeader title="Reports" subtitle="MongoDB aggregation pipelines and queries" />
      <Section title="Aggregation reports" base="reports" names={REPORTS} />
      <Section title="Advanced queries" base="queries" names={QUERIES} />
      <div className="grid gap-4 lg:grid-cols-2">{CHART_NAMES.map((n) => <ReportChart key={n} name={n} />)}</div>
    </>
  );
}
