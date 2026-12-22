import { useState } from 'react';
import useFetch from '../hooks/useFetch';
import ResourcePage from '../components/ResourcePage';
import { Badge, DataTable, Modal } from '../components/ui';
import { date, money } from '../utils/format';

const list = (values) => values.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }));
const status = (name, label) => ({ name, label, type: 'select', options: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] });

function CategoryBooks({ category, onClose }) {
  const books = useFetch(`/books?category=${category._id}&limit=100`);
  return (
    <Modal title={`Books in ${category.name}`} onClose={onClose}>
      <DataTable rows={books.data?.items} columns={[{ label: 'Title', key: 'title' }, { label: 'Available', key: 'availableCopies' }]} />
    </Modal>
  );
}

export function Categories() {
  const [open, setOpen] = useState(null);
  return (
    <>
      <ResourcePage title="Categories" noun="Category" path="categories"
        columns={[{ label: 'Name', key: 'name' }, { label: 'Description', key: 'description' }, { label: 'Status', render: (c) => <Badge value={c.status} /> }, { label: 'Created', render: (c) => date(c.createdAt) }]}
        fields={() => [{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'status', label: 'Status', type: 'select', options: list(['active', 'inactive']) }]}
        extraActions={(c) => <button type="button" className="btn-light btn-sm" onClick={() => setOpen(c)}>Books</button>} />
      {open && <CategoryBooks category={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export const Authors = () => (
  <ResourcePage title="Authors" noun="Author" path="authors"
    columns={[{ label: 'Name', key: 'name' }, { label: 'Country', key: 'country' }, { label: 'Born', render: (a) => date(a.dateOfBirth) }, { label: 'Biography', key: 'biography' }]}
    fields={() => [{ name: 'name', label: 'Name', required: true }, { name: 'country', label: 'Country' }, { name: 'dateOfBirth', label: 'Date of birth', type: 'date' }, { name: 'biography', label: 'Biography', type: 'textarea' }]}
    toForm={(a) => ({ ...a, dateOfBirth: a.dateOfBirth?.slice(0, 10) })} />
);

export const Publishers = () => (
  <ResourcePage title="Publishers" noun="Publisher" path="publishers"
    columns={[{ label: 'Name', key: 'name' }, { label: 'Email', key: 'email' }, { label: 'Contact', key: 'contactNumber' }, { label: 'Address', key: 'address' }, { label: 'Website', key: 'website' }]}
    fields={() => [{ name: 'name', label: 'Name', required: true }, { name: 'email', label: 'Email', type: 'email' }, { name: 'contactNumber', label: 'Contact number' }, { name: 'address', label: 'Address' }, { name: 'website', label: 'Website', type: 'url' }]} />
);

function History({ member, onClose }) {
  const { data } = useFetch(`/members/${member._id}/history`);
  return (
    <Modal title={`${member.name}: history`} onClose={onClose}>
      <p className="mb-2 text-sm">Unpaid fines: <strong>{money(data?.unpaid)}</strong></p>
      <DataTable rows={data?.borrowings} pageSize={6} columns={[{ label: 'Book', render: (l) => l.book?.title }, { label: 'Issued', render: (l) => date(l.issueDate) }, { label: 'Returned', render: (l) => date(l.returnDate) }]} />
    </Modal>
  );
}

const personFields = (row) => [
  { name: 'name', label: 'Full name', required: true }, { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'password', label: row._id ? 'New password (blank to keep)' : 'Password (8+, upper, lower, number)', type: 'password', required: !row._id },
  { name: 'phone', label: 'Phone' },
];
const toForm = (u) => ({ ...u, password: '', address: u.address?.street, city: u.address?.city, isActive: String(u.isActive) });
const toBody = ({ address, city, isActive, ...v }) => ({ ...v, ...((address || city) && { address: { street: address, city } }), ...(isActive && { isActive: isActive === 'true' }) });
const base = [{ label: 'Name', key: 'name' }, { label: 'Email', key: 'email' }, { label: 'Phone', key: 'phone' }, { label: 'Status', render: (u) => <Badge value={u.isActive ? 'active' : 'inactive'} /> }];

export function Members() {
  const [open, setOpen] = useState(null);
  return (
    <>
      <ResourcePage title="Members" noun="Member" path="members" toForm={toForm} toBody={toBody}
        columns={[{ label: 'Reg. no.', key: 'registrationNumber' }, ...base.slice(0, 3), { label: 'Type', key: 'membershipType' }, { label: 'On loan', key: 'activeLoans' }, { label: 'Registered', render: (u) => date(u.createdAt) }, base[3]]}
        fields={(row) => [...personFields(row), { name: 'registrationNumber', label: 'Registration number' }, { name: 'address', label: 'Street address' }, { name: 'city', label: 'City' }, { name: 'membershipType', label: 'Membership type', type: 'select', options: list(['student', 'faculty', 'general']) }, ...(row._id ? [status('isActive', 'Membership status')] : [])]}
        extraActions={(u) => <button type="button" className="btn-light btn-sm" onClick={() => setOpen(u)}>History</button>} />
      {open && <History member={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export const Librarians = () => (
  <ResourcePage title="Librarians" noun="Librarian" path="librarians" columns={base} toForm={toForm} toBody={toBody}
    fields={(row) => [...personFields(row), ...(row._id ? [status('isActive', 'Account status')] : [])]} />
);
