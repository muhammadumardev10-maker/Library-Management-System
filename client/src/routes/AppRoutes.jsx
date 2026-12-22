import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { homeFor } from '../utils/format';
import PublicLayout from '../layouts/PublicLayout';
import AppLayout from '../layouts/AppLayout';
import Landing from '../pages/Landing';
import { Login, Signup, ForgotPassword, ResetPassword } from '../pages/Auth';
import Books from '../pages/Books';
import BookDetails from '../pages/BookDetails';
import Dashboard from '../pages/Dashboard';
import MemberDashboard from '../pages/MemberDashboard';
import { Categories, Authors, Publishers, Members, Librarians } from '../pages/Manage';
import Borrowings from '../pages/Borrowings';
import Reservations from '../pages/Reservations';
import { Fines, Payments } from '../pages/Money';
import Reports from '../pages/Reports';
import { Profile, Settings } from '../pages/Account';

// The server enforces permissions; these guards only keep the interface tidy.
function Guard({ roles, children }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />;
  return children;
}

export default function AppRoutes() {
  const { user } = useAuth();
  const staff = (page) => <Guard roles={['admin', 'librarian']}>{page}</Guard>;
  const admin = (page) => <Guard roles={['admin']}>{page}</Guard>;
  const guest = (page) => (user ? <Navigate to={homeFor(user)} replace /> : page);
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={guest(<Login />)} />
        <Route path="/signup" element={guest(<Signup />)} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/catalogue" element={<Books />} />
        <Route path="/books/:id" element={<BookDetails />} />
      </Route>
      <Route element={<Guard><AppLayout /></Guard>}>
        <Route path="/dashboard" element={staff(<Dashboard />)} />
        <Route path="/member" element={<Guard roles={['member']}><MemberDashboard /></Guard>} />
        <Route path="/catalogue-app" element={<Books />} />
        <Route path="/book/:id" element={<BookDetails />} />
        <Route path="/manage/books" element={staff(<Books manage />)} />
        <Route path="/manage/categories" element={staff(<Categories />)} />
        <Route path="/manage/authors" element={staff(<Authors />)} />
        <Route path="/manage/publishers" element={staff(<Publishers />)} />
        <Route path="/manage/members" element={staff(<Members />)} />
        <Route path="/manage/librarians" element={admin(<Librarians />)} />
        <Route path="/borrowings" element={<Borrowings />} />
        <Route path="/reservations" element={<Reservations />} />
        <Route path="/fines" element={<Fines />} />
        <Route path="/payments" element={<Payments />} />
        <Route path="/reports" element={staff(<Reports />)} />
        <Route path="/settings" element={admin(<Settings />)} />
        <Route path="/profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
