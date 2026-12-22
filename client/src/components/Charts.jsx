import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useFetch from '../hooks/useFetch';
import { Empty } from './ui';

const PALETTE = ['#2563c9', '#0f2747', '#38bdf8', '#64748b', '#0d9488', '#f59e0b', '#8b5cf6', '#ef4444'];

const CHARTS = {
  monthlyBorrowing: { title: 'Monthly borrowing', x: 'month', series: ['issued', 'returned'], type: 'line' },
  categoryDistribution: { title: 'Books by category', x: 'category', series: ['titles'], type: 'pie' },
  mostBorrowedBooks: { title: 'Most borrowed books', x: 'title', series: ['timesBorrowed'] },
  topActiveMembers: { title: 'Top active members', x: 'name', series: ['borrowings'] },
  overdueBooks: { title: 'Overdue books (days late)', x: 'title', series: ['daysOverdue'] },
  fineByMonth: { title: 'Fine collection by month (PKR)', x: 'month', series: ['collected'] },
};

function Plot({ spec, rows }) {
  const axes = [
    <CartesianGrid key="g" strokeDasharray="3 3" />,
    <XAxis key="x" dataKey={spec.x} tick={{ fontSize: 11 }} tickFormatter={(v) => (String(v).length > 12 ? `${String(v).slice(0, 11)}…` : v)} />,
    <YAxis key="y" allowDecimals={false} tick={{ fontSize: 11 }} />, <Tooltip key="t" />,
  ];
  if (spec.type === 'pie') {
    return (
      <PieChart>
        <Pie data={rows} dataKey={spec.series[0]} nameKey={spec.x} outerRadius={85} isAnimationActive={false}>{rows.map((r, i) => <Cell key={r[spec.x]} fill={PALETTE[i % PALETTE.length]} />)}</Pie>
        <Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} />
      </PieChart>
    );
  }
  if (spec.type === 'line') return <LineChart data={rows}>{axes}<Legend />{spec.series.map((s, i) => <Line key={s} dataKey={s} stroke={PALETTE[i]} strokeWidth={2} isAnimationActive={false} />)}</LineChart>;
  return <BarChart data={rows}>{axes}{spec.series.map((s, i) => <Bar key={s} dataKey={s} fill={PALETTE[i]} radius={[4, 4, 0, 0]} isAnimationActive={false} />)}</BarChart>;
}

export function ReportChart({ name }) {
  const spec = CHARTS[name];
  const { data, error } = useFetch(`/reports/${name}`);
  const rows = data?.rows.slice(0, 8);
  return (
    <div className="card">
      <h2 className="mb-2">{spec.title}</h2>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {rows?.length === 0 && <Empty text="No data yet." />}
      {rows?.length > 0 && <div className="h-64"><ResponsiveContainer width="100%" height="100%">{Plot({ spec, rows })}</ResponsiveContainer></div>}
    </div>
  );
}

export const CHART_NAMES = Object.keys(CHARTS);
