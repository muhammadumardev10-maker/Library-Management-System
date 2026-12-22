import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { FiBarChart2, FiBook, FiBookmark, FiCreditCard, FiDollarSign, FiEdit3, FiGrid, FiHome, FiLayers, FiLogOut, FiMenu, FiRepeat, FiSearch, FiSettings, FiShield, FiUser, FiUsers, FiBriefcase } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext';

const STAFF = [['/dashboard', 'Dashboard', FiHome], ['/manage/books', 'Books', FiBook], ['/manage/categories', 'Categories', FiGrid], ['/manage/authors', 'Authors', FiEdit3], ['/manage/publishers', 'Publishers', FiBriefcase], ['/manage/members', 'Members', FiUsers], ['/borrowings', 'Issue & Return', FiRepeat], ['/reservations', 'Reservations', FiBookmark], ['/fines', 'Fines', FiDollarSign], ['/payments', 'Payments', FiCreditCard], ['/reports', 'Reports', FiBarChart2]];
const ADMIN = [['/manage/librarians', 'Librarians', FiShield], ['/settings', 'Settings', FiSettings]];
const MEMBER = [['/member', 'Dashboard', FiHome], ['/catalogue-app', 'Browse Books', FiLayers], ['/reservations', 'My Reservations', FiBookmark], ['/borrowings', 'My Borrowings', FiRepeat], ['/fines', 'My Fines', FiDollarSign], ['/payments', 'My Payments', FiCreditCard]];

export default function AppLayout() {
  const { user, isStaff, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const links = isStaff ? [...STAFF, ...(isAdmin ? ADMIN : [])] : MEMBER;
  const search = (e) => { e.preventDefault(); navigate(`${isStaff ? '/manage/books' : '/catalogue-app'}?q=${encodeURIComponent(q)}`); };

  return (
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-40 w-56 overflow-y-auto bg-navy p-3 text-white transition-transform lg:static lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="px-3 py-2 text-xl font-bold">Library<span className="text-sky-300">MS</span></div>
        <nav className="mt-2 space-y-1">
          {links.map(([to, text, Icon]) => (
            <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-accent' : 'text-slate-300 hover:bg-white/10'}`}><Icon />{text}</NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-2">
          <button type="button" aria-label="Menu" className="btn-light lg:hidden" onClick={() => setOpen(!open)}><FiMenu /></button>
          <form onSubmit={search} className="relative hidden w-full max-w-sm sm:block">
            <FiSearch className="absolute left-3 top-3 text-slate-400" />
            <input className="input pl-9" aria-label="Search books" placeholder="Search books…" value={q} onChange={(e) => setQ(e.target.value)} />
          </form>
          <div className="relative ml-auto">
            <button type="button" className="btn-light" aria-expanded={menu} onClick={() => setMenu(!menu)}><FiUser />{user.name} <span className="rounded bg-slate-100 px-1 text-xs capitalize">{user.role}</span></button>
            {menu && (
              <div className="absolute right-0 z-30 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                <NavLink to="/profile" onClick={() => setMenu(false)} className="btn w-full justify-start"><FiUser />My profile</NavLink>
                <button type="button" className="btn w-full justify-start" onClick={async () => { await logout(); navigate('/login'); }}><FiLogOut />Log out</button>
              </div>
            )}
          </div>
        </header>
        <main className="p-4"><Outlet /></main>
      </div>
    </div>
  );
}
