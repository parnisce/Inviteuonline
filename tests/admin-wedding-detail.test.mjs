import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inviteLinks, percent, ratio } from '../src/admin/weddingLinks.js'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('invitation links are built from the site address and the wedding slug', () => {
  assert.deepEqual(inviteLinks('https://inviteuonline.pages.dev', 'olivia-and-james'), {
    invitation: 'https://inviteuonline.pages.dev/w/olivia-and-james',
    rsvp: 'https://inviteuonline.pages.dev/w/olivia-and-james/rsvp',
  })
})

test('a trailing slash on the origin does not double up', () => {
  assert.equal(inviteLinks('https://x.test/', 'a-b').invitation, 'https://x.test/w/a-b')
  assert.equal(inviteLinks('https://x.test///', 'a-b').rsvp, 'https://x.test/w/a-b/rsvp')
})

test('no slug means no links', () => {
  assert.equal(inviteLinks('https://x.test', null), null)
  assert.equal(inviteLinks('https://x.test', ''), null)
})

test('progress helpers cope with empty and odd numbers', () => {
  assert.equal(ratio(3, 10), '3 of 10')
  assert.equal(ratio(0, 0), '—')
  assert.equal(ratio(undefined, undefined), '—')
  assert.equal(percent(1, 3), 33)
  assert.equal(percent(5, 0), 0)
  assert.equal(percent(null, 4), 0)
  assert.equal(percent('2', '4'), 50)
})

test('the weddings list opens the detail page from the name link and from the whole row', () => {
  const list = read('src/admin/pages/Weddings.jsx')
  assert.match(list, /to=\{`\/admin\/weddings\/\$\{row\.original\.id\}`\}/)
  assert.match(list, /onRowClick=\{\(r\) => navigate\(`\/admin\/weddings\/\$\{r\.id\}`\)\}/)
})

test('row clicks ignore links, buttons and fields inside the row (so Suspend does not navigate)', () => {
  const table = read('src/admin/DataTable.jsx')
  assert.match(table, /onRowClick/)
  assert.match(table, /closest\('a,button,input,select,textarea,label'\)/)
})

test('the detail page is routed under the admin guard and reads through the admin function', () => {
  const app = read('src/App.jsx')
  assert.match(app, /path="weddings\/:id" element=\{<WeddingDetail \/>\}/)
  assert.ok(app.indexOf('path="/admin"') < app.indexOf('weddings/:id'))
  const page = read('src/admin/pages/WeddingDetail.jsx')
  assert.match(page, /supabase\.rpc\('admin_wedding_detail'/)
})

test('the detail page only shows totals, never guest or vendor records', () => {
  const page = read('src/admin/pages/WeddingDetail.jsx')
  for (const table of ['guests', 'vendors', 'guestbook_messages', 'tasks', 'budget_items']) assert.equal(page.includes(`from('${table}')`), false, `must not read ${table} directly`)
  for (const field of ['first_name', 'last_name', 'rsvp_message', 'dietary', 'contract_path']) assert.equal(page.includes(field), false, `must not show ${field}`)
})

test('the migration is super-admin only, closed to the public and in the combined SQL', () => {
  const m = read('supabase/migrations/021_admin_wedding_detail.sql')
  assert.match(m, /if not public\.is_super_admin\(\) then raise exception 'forbidden'/)
  assert.match(m, /revoke all on function public\.admin_wedding_detail\(uuid\) from public, anon/)
  assert.match(m, /security definer/)
  assert.match(m, /set search_path = ''/)
  assert.ok(read('supabase/ALL_IN_ORDER.sql').includes('021_admin_wedding_detail.sql'))
  assert.ok(read('supabase/UPGRADE_009_TO_021.sql').includes('021_admin_wedding_detail.sql'))
})
