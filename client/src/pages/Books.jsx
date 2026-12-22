import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FiBook } from 'react-icons/fi';
import { toast } from 'react-toastify';
import http from '../services/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { ConfirmDialog, DataTable, Empty, ErrorBox, FormModal, PageHeader, Pager } from '../components/ui';
import { toOptions } from '../utils/format';

export default function Books({ manage = false }) {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [extra, setExtra] = useState({ category: '', author: '', year: '', available: '', sort: 'title' });
  const [page, setPage] = useState(1);
  const q = params.get('q') || '';
  const books = useFetch(`/books?${new URLSearchParams({ q, page, limit: 12, ...extra })}`);
  const categories = useFetch('/categories');
  const authors = useFetch('/authors');
  const publishers = useFetch(manage ? '/publishers' : null);
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const set = (k, v) => { setExtra((e) => ({ ...e, [k]: v })); setPage(1); };
  const link = (b) => (user ? `/book/${b._id}` : `/books/${b._id}`);
  const reserve = (b) => http.post('/reservations', { bookId: b._id }).then(() => toast.success(`Reserved “${b.title}”`)).catch((e) => toast.error(e.message));

  const fields = [
    { name: 'title', label: 'Title', required: true }, { name: 'isbn', label: 'ISBN-13', required: true },
    { name: 'category', label: 'Category', type: 'select', options: toOptions(categories.data), required: true },
    { name: 'authors', label: 'Authors', type: 'multiselect', options: toOptions(authors.data), required: true },
    { name: 'publisher', label: 'Publisher', type: 'select', options: toOptions(publishers.data), required: true },
    { name: 'publishedYear', label: 'Publication year', type: 'number', required: true },
    { name: 'totalCopies', label: 'Total copies', type: 'number', required: true },
    { name: 'language', label: 'Language' }, { name: 'edition', label: 'Edition' }, { name: 'shelfNumber', label: 'Shelf number' },
    { name: 'coverImage', label: 'Cover image URL', type: 'url' }, { name: 'description', label: 'Description', type: 'textarea' },
  ];
  const initial = editing?._id ? { ...editing, category: editing.category?._id, publisher: editing.publisher?._id, authors: editing.authors.map((a) => a._id) } : {};
  const save = async (v) => { await (editing._id ? http.put(`/books/${editing._id}`, v) : http.post('/books', v)); books.reload(); };
  const items = books.data?.items;

  return (
    <>
      <PageHeader title={manage ? 'Manage Books' : 'Book Catalogue'} subtitle={books.data && `${books.data.total} titles`}>
        {manage && <button type="button" className="btn-primary" onClick={() => setEditing({})}>Add book</button>}
      </PageHeader>
      <div className="card mb-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <input className="input" aria-label="Search" placeholder="Title, ISBN or author" value={q} onChange={(e) => { setParams(e.target.value ? { q: e.target.value } : {}); setPage(1); }} />
        <select className="input" aria-label="Category" value={extra.category} onChange={(e) => set('category', e.target.value)}><option value="">All categories</option>{toOptions(categories.data).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <select className="input" aria-label="Author" value={extra.author} onChange={(e) => set('author', e.target.value)}><option value="">All authors</option>{toOptions(authors.data).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        <input className="input" aria-label="Year" type="number" placeholder="Year" value={extra.year} onChange={(e) => set('year', e.target.value)} />
        <select className="input" aria-label="Availability" value={extra.available} onChange={(e) => set('available', e.target.value)}><option value="">Any availability</option><option value="true">Available now</option></select>
        <select className="input" aria-label="Sort" value={extra.sort} onChange={(e) => set('sort', e.target.value)}><option value="title">Title A–Z</option><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="available">Most available</option></select>
      </div>
      <ErrorBox message={books.error} />
      {manage ? (
        <DataTable rows={items} pageSize={12} columns={[
          { label: 'Title', render: (b) => <Link className="link" to={link(b)}>{b.title}</Link> },
          { label: 'ISBN', key: 'isbn' }, { label: 'Category', render: (b) => b.category?.name }, { label: 'Shelf', key: 'shelfNumber' },
          { label: 'Available', render: (b) => `${b.availableCopies} / ${b.totalCopies}` },
          { label: 'Actions', render: (b) => <div className="flex gap-1"><button type="button" className="btn-light btn-sm" onClick={() => setEditing(b)}>Edit</button><button type="button" className="btn-danger btn-sm" onClick={() => setRemoving(b)}>Delete</button></div> },
        ]} />
      ) : (
        <>
          {items?.length === 0 && <Empty text="No books match your search." />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {items?.map((b) => (
              <article className="card flex flex-col" key={b._id}>
                {b.coverImage ? <img src={b.coverImage} alt="" className="mb-3 h-40 w-full rounded-lg object-cover" /> : <div className="mb-3 flex h-40 items-center justify-center rounded-lg bg-slate-100"><FiBook className="size-10 text-slate-400" /></div>}
                <Link className="link" to={link(b)}>{b.title}</Link>
                <p className="text-sm text-slate-500">{b.authors.map((a) => a.name).join(', ')}</p>
                <p className={`mt-auto pt-2 text-sm font-medium ${b.availableCopies ? 'text-green-700' : 'text-red-700'}`}>{b.availableCopies ? `${b.availableCopies} available` : 'Not available'}</p>
                {user?.role === 'member' && <button type="button" className="btn-light mt-2" onClick={() => reserve(b)}>Reserve</button>}
              </article>
            ))}
          </div>
        </>
      )}
      {books.data?.pages > 1 && <Pager page={page} pages={books.data.pages} onChange={setPage} />}
      {editing && <FormModal title={editing._id ? 'Edit book' : 'Add book'} success="Book saved" fields={fields} initial={initial} onSubmit={save} onClose={() => setEditing(null)} />}
      {removing && <ConfirmDialog message={`Delete “${removing.title}”?`} onClose={() => setRemoving(null)} onConfirm={() => http.delete(`/books/${removing._id}`).then(() => { toast.success('Book deleted'); books.reload(); }).catch((e) => toast.error(e.message))} />}
    </>
  );
}
