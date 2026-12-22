import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import http from '../services/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { ErrorBox } from '../components/ui';

export default function BookDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: b, error } = useFetch(`/books/${id}`);
  if (!b) return <><ErrorBox message={error} />{!error && <p className="text-slate-500">Loading…</p>}</>;
  const rows = [['Authors', b.authors.map((a) => a.name).join(', ')], ['ISBN', b.isbn], ['Category', b.category?.name], ['Publisher', b.publisher?.name], ['Publication year', b.publishedYear], ['Language', b.language], ['Edition', b.edition], ['Shelf number', b.shelfNumber], ['Availability', `${b.availableCopies} of ${b.totalCopies} copies`]];
  return (
    <div className="card mx-auto max-w-2xl p-6">
      {b.coverImage && <img src={b.coverImage} alt="" className="mb-4 h-60 rounded-lg" />}
      <h1>{b.title}</h1>
      {b.description && <p className="mt-1 text-slate-600">{b.description}</p>}
      <dl className="my-4 grid grid-cols-3 gap-y-1 text-sm">
        {rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="col-span-2">{v || '—'}</dd></div>)}
      </dl>
      {user?.role === 'member' && <button type="button" className="btn-primary" onClick={() => http.post('/reservations', { bookId: b._id }).then(() => toast.success('Book reserved')).catch((e) => toast.error(e.message))}>Reserve this book</button>}
      {!user && <Link className="btn-primary" to="/login">Log in to reserve</Link>}
    </div>
  );
}
