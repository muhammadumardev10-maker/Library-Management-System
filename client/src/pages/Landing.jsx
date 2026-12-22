import { Link } from 'react-router-dom';
import { FiBook, FiClock, FiShield } from 'react-icons/fi';
import useFetch from '../hooks/useFetch';

export default function Landing() {
  const books = useFetch('/books?limit=1');
  return (
    <>
      <section className="rounded-2xl bg-navy p-10 text-white">
        <h1 className="text-3xl text-white">Your library, organised</h1>
        <p className="mt-2 max-w-xl text-slate-300">Search the catalogue, reserve books and keep track of due dates and fines.{books.data && ` ${books.data.total} titles available to browse.`}</p>
        <div className="mt-5 flex gap-3"><Link className="btn-primary" to="/catalogue">Browse catalogue</Link><Link className="btn-light text-navy" to="/signup">Become a member</Link></div>
      </section>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {[[FiBook, 'Catalogue', 'Search by title, ISBN or author and filter by category and year.'], [FiClock, 'Due dates', 'See what you have borrowed and when it is due.'], [FiShield, 'Secure accounts', 'Role-based access for members, librarians and administrators.']].map(([Icon, t, d]) => (
          <div className="card" key={t}><Icon className="mb-2 size-6 text-accent" /><h2>{t}</h2><p className="text-sm text-slate-500">{d}</p></div>
        ))}
      </div>
    </>
  );
}
