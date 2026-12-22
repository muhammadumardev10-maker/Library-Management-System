import { useState } from 'react';
import { toast } from 'react-toastify';
import http from '../services/api';
import useFetch from '../hooks/useFetch';
import { ConfirmDialog, DataTable, FormModal, PageHeader } from './ui';

/** List, search, add, edit and delete for one resource. */
export default function ResourcePage({ title, noun, path, columns, fields, canDelete = true, searchable = true, extraActions, toForm = (r) => r, toBody = (v) => v }) {
  const [q, setQ] = useState('');
  const list = useFetch(`/${path}?q=${encodeURIComponent(q)}`);
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const remove = () => http.delete(`/${path}/${removing._id}`).then(() => { toast.success(`${noun} deleted`); list.reload(); }).catch((e) => toast.error(e.message));
  const save = async (values) => {
    await (editing._id ? http.put(`/${path}/${editing._id}`, toBody(values)) : http.post(`/${path}`, toBody(values)));
    list.reload();
  };
  const actions = { label: 'Actions', render: (row) => (
    <div className="flex gap-1">
      {extraActions?.(row)}
      <button type="button" className="btn-light btn-sm" onClick={() => setEditing(row)}>Edit</button>
      {canDelete && <button type="button" className="btn-danger btn-sm" onClick={() => setRemoving(row)}>Delete</button>}
    </div>
  ) };
  return (
    <>
      <PageHeader title={title}>
        {searchable && <input className="input w-56" aria-label="Search" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />}
        <button type="button" className="btn-primary" onClick={() => setEditing({})}>Add {noun}</button>
      </PageHeader>
      <DataTable rows={list.data} error={list.error} columns={[...columns, actions]} />
      {editing && <FormModal title={`${editing._id ? 'Edit' : 'Add'} ${noun}`} success={`${noun} saved`} fields={fields(editing)} initial={editing._id ? toForm(editing) : {}} onSubmit={save} onClose={() => setEditing(null)} />}
      {removing && <ConfirmDialog message={`Delete ${removing.name}?`} onConfirm={remove} onClose={() => setRemoving(null)} />}
    </>
  );
}
