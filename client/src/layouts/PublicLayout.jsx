import { Link, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homeFor } from '../utils/format';

export default function PublicLayout() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-4 bg-navy px-5 py-3 text-white">
        <Link to="/" className="text-xl font-bold">Library<span className="text-sky-300">MS</span></Link>
        <nav className="ml-auto flex items-center gap-4 text-sm">
          <Link to="/catalogue">Catalogue</Link>
          {user ? <Link className="btn-primary" to={homeFor(user)}>My dashboard</Link> : <><Link to="/login">Log in</Link><Link className="btn-primary" to="/signup">Sign up</Link></>}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl p-5"><Outlet /></main>
    </div>
  );
}
