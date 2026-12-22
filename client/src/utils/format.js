export const date = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const money = (n) => `PKR ${Number(n || 0).toLocaleString('en-US')}`;
export const toOptions = (rows) => (rows || []).map((r) => ({ value: r._id, label: r.name || r.title }));
export const words = (key) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
export const homeFor = (user) => (!user ? '/' : user.role === 'member' ? '/member' : '/dashboard');
