import { prepareImage } from '@/lib/image'
import { useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import DataTable from './DataTable'
import useAsync, { unwrap } from './useAsync'
import { Btn, Confirm, ErrorBox, FormField, Loading, Modal, PageHeader, useToast } from './ui'

// Convert between form strings and DB values.
const toForm = (f, v) => (f.type === 'file' ? null : f.type === 'lines' ? (v ?? []).join('\n') : f.type === 'json' ? JSON.stringify(v ?? {}, null, 2) : v ?? (f.type === 'checkbox' ? false : ''))
function fromForm(f, v) {
  if (f.type === 'number') return v === '' || v == null ? null : Number(v)
  if (f.type === 'lines') return String(v).split('\n').map((s) => s.trim()).filter(Boolean)
  if (f.type === 'json') return JSON.parse(v || '{}')
  if (f.type === 'date' || f.type === 'datetime-local') return v ? new Date(v).toISOString() : null
  if (f.type === 'select' && f.allowEmpty && v === '') return null
  return v
}

/**
 * Generic admin CRUD page over one table. Authorization is enforced by RLS (super admin only);
 * changes are audit-logged by a database trigger.
 */
export default function ResourcePage({ table, title, subtitle, pk = 'id', columns, fields, order = 'created_at', ascending = false, canCreate = true, canDelete = false, defaults = {}, scope = {}, canWrite = true, toolbar, onChange, createLabel = 'New', rowActions, empty, sortRows, filterRows, paginate = true }) {
  const toast = useToast()
  const { data, error, loading, reload } = useAsync(async () => (({ rows }) => (sortRows ? sortRows(rows) : rows))({ rows: unwrap(await supabase.from(table).select('*').match(scope).order(order, { ascending })) }), [table, JSON.stringify(scope)])
  const refresh = () => { reload(); onChange?.() }
  const shown = useMemo(() => (data && filterRows ? filterRows(data) : data), [data, filterRows])
  const [editing, setEditing] = useState(null) // {row|null, form}
  const [deleting, setDeleting] = useState(null)
  const [saving, setSaving] = useState(false)

  const openForm = (row) => setEditing({ row, form: Object.fromEntries(fields.map((f) => [f.name, toForm(f, row ? row[f.name] : defaults[f.name])])) })

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {}
      for (const f of fields.filter((x) => !x.readonly && !(editing.row && x.createOnly))) {
        const v = editing.form[f.name]
        if (f.type === 'file') {
          if (v instanceof File) {
            let body = v, type = v.type, name = v.name
            if (/^image\//.test(v.type)) ({ blob: body, type, name } = await prepareImage(v))
            const path = `${scope.wedding_id}/${f.folder ?? 'files'}/${crypto.randomUUID()}-${name.replace(/[^\w.-]+/g, '_')}`
            const { error: upErr } = await supabase.storage.from(f.bucket).upload(path, body, { contentType: type })
            if (upErr) throw upErr
            payload[f.name] = path
          }
        } else payload[f.name] = fromForm(f, v)
      }
      Object.assign(payload, editing.row ? {} : scope)
      const q = editing.row ? supabase.from(table).update(payload).eq(pk, editing.row[pk]) : supabase.from(table).insert(payload)
      unwrap(await q.select())
      toast(editing.row ? 'Saved.' : 'Created.')
      setEditing(null)
      refresh()
    } catch (err) {
      toast(err instanceof SyntaxError ? 'Invalid JSON.' : err.message, 'error')
    }
    setSaving(false)
  }

  const cols = useMemo(() => [
    ...columns,
    { id: 'actions', header: '', enableSorting: false, cell: ({ row }) => (
      <div className="flex justify-end gap-2 whitespace-nowrap">
        {canWrite && rowActions?.(row.original, refresh, toast)}
        {canWrite && <Btn variant="ghost" className="!px-2.5 !py-1 text-xs" onClick={() => openForm(row.original)}>Edit</Btn>}
        {canWrite && canDelete && <Btn variant="ghost" className="!px-2.5 !py-1 text-xs !text-clay" onClick={() => setDeleting(row.original)}>Delete</Btn>}
      </div>) },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [columns, rowActions, canDelete, canWrite])

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} actions={<>{toolbar}{canWrite && canCreate && <Btn onClick={() => openForm(null)}>+ {createLabel}</Btn>}</>} />
      {loading ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : <DataTable data={shown} columns={cols} empty={empty ?? 'Nothing here yet.'} paginate={paginate} />}
      {editing && (
        <Modal title={editing.row ? `Edit ${title.toLowerCase()}` : createLabel} onClose={() => setEditing(null)} wide>
          <form onSubmit={save} className="space-y-4">
            {fields.filter((f) => !(editing.row && f.createOnly)).map((f) => {
              const setField = (v) => setEditing((s) => ({ ...s, form: { ...s.form, [f.name]: v } }))
              const setOther = (name, v) => setEditing((s) => ({ ...s, form: { ...s.form, [name]: v } }))
              return <div key={f.name}><FormField f={f} value={editing.form[f.name]} onChange={setField} />{f.below?.(editing.form, setOther, editing.row)}</div>
            })}
            <div className="flex justify-end gap-2 pt-2"><Btn variant="ghost" onClick={() => setEditing(null)}>Cancel</Btn><button type="submit" disabled={saving} className="rounded-md bg-forest px-3.5 py-2 text-sm font-semibold text-warm hover:bg-deep disabled:opacity-50">{saving ? 'Saving…' : 'Save'}</button></div>
          </form>
        </Modal>
      )}
      {deleting && <Confirm danger title="Delete permanently?" message="This cannot be undone. The deletion is recorded in the activity log." confirmLabel="Delete" onClose={() => setDeleting(null)} onConfirm={async () => {
        try { unwrap(await supabase.from(table).delete().eq(pk, deleting[pk]).select()); toast('Deleted.') } catch (err) { toast(err.message, 'error') }
        setDeleting(null); refresh()
      }} />}
    </>
  )
}
