import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import {
  Ban,
  ShieldCheck,
  Trash2,
  KeyRound,
  RotateCcw,
  Users,
  MessagesSquare,
  LayoutGrid,
  ScrollText,
  ChevronDown,
} from 'lucide-react'
import { api, useStore } from '../store'
import { Avatar, Tag, Empty } from '../components/ui'
const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'groups', label: 'Groups', icon: MessagesSquare },
  { id: 'log', label: 'Activity log', icon: ScrollText },
]
const when = (iso) =>
  iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Never'
export default function Admin() {
  const { state } = useStore()
  const [tab, setTab] = useState('overview')
  const [toast, setToast] = useState('')
  if (!state.user.isAdmin) return <Navigate to="/app" replace />
  const say = (m) => {
    setToast(m)
    setTimeout(() => setToast(''), 4e3)
  }
  return (
    <div className="page admin">
      <header className="page-head">
        <div>
          <p className="eyebrow">Admin</p>
          <h1>Admin panel</h1>
          <p className="muted">
            See who signed up, moderate accounts and groups, and review what admins did.
          </p>
        </div>
      </header>
      <div className="admin-tabs" role="tablist">
        {TABS.map(({ id, label, icon: I }) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={`chip ${tab === id ? 'on' : ''}`}
            onClick={() => setTab(id)}
          >
            <I size={15} /> {label}
          </button>
        ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'users' && <UsersTab say={say} />}
      {tab === 'groups' && <GroupsTab say={say} />}
      {tab === 'log' && <LogTab />}
      {toast && (
        <div className="toast" role="alert">
          {toast}
        </div>
      )}
    </div>
  )
}
function useData(path, deps = []) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  const load = useCallback(async () => {
    try {
      setData(await api(path))
      setErr('')
    } catch (e) {
      setErr(e.message)
    }
  }, [path])
  useEffect(() => {
    load()
  }, [load, ...deps])
  return { data, err, reload: load }
}
function Overview() {
  const { data: s, err } = useData('/admin/stats')
  if (err) return <p className="error">{err}</p>
  if (!s) return <p className="muted">Loading…</p>
  const cards = [
    ['Accounts', s.users],
    ['New this week', s.newThisWeek],
    ['Active this week', s.activeThisWeek],
    ['Banned', s.banned],
    ['Study groups', s.groups],
    ['Messages', s.messages],
    ['Sessions', s.sessions],
    ['Notes & files', s.files],
  ]
  const max = Math.max(1, ...s.signups.map((x) => x.count))
  return (
    <>
      <div className="admin-stats">
        {cards.map(([label, n]) => (
          <div className="card admin-stat" key={label}>
            <b>{n}</b>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <section className="card admin-chart">
        <h3>New accounts, last 14 days</h3>
        <div className="bars" role="img" aria-label="New accounts per day for the last 14 days">
          {s.signups.map((d) => (
            <div className="bar-col" key={d.date} title={`${d.date}: ${d.count}`}>
              <span className="bar-n">{d.count || ''}</span>
              <div className="bar" style={{ height: `${(d.count / max) * 100}%` }} />
              <span className="bar-d">{d.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
function UsersTab({ say }) {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const { data, err, reload } = useData(`/admin/users?q=${encodeURIComponent(q)}&status=${status}`)
  const act = async (fn, ok) => {
    try {
      const r = await fn()
      if (ok) say(typeof ok === 'function' ? ok(r) : ok)
      reload()
    } catch (e) {
      say(e.message)
    }
  }
  const ban = (u) => {
    const reason = window.prompt(`Ban ${u.name}? Optionally enter a reason (they will see it):`, '')
    if (reason === null) return
    act(() => api(`/admin/users/${u.id}/ban`, { method: 'POST', body: { reason } }), `${u.name} was banned`)
  }
  const unban = (u) =>
    act(() => api(`/admin/users/${u.id}/unban`, { method: 'POST' }), `${u.name} was unbanned`)
  const del = (u) =>
    window.confirm(
      `Permanently delete ${u.name}'s account (${u.email}) and their messages? This cannot be undone.`,
    ) && act(() => api(`/admin/users/${u.id}`, { method: 'DELETE' }), 'Account deleted')
  const reset = (u) =>
    window.confirm(`Reset ${u.name}'s password? You'll get a temporary password to give them.`) &&
    act(
      () => api(`/admin/users/${u.id}/reset-password`, { method: 'POST' }),
      (r) => `Temporary password for ${u.email}: ${r.password}`,
    )
  const role = (u, admin) =>
    window.confirm(admin ? `Make ${u.name} an admin?` : `Remove admin rights from ${u.name}?`) &&
    act(
      () => api(`/admin/users/${u.id}/admin`, { method: 'POST', body: { admin } }),
      admin ? `${u.name} is now an admin` : 'Admin rights removed',
    )
  return (
    <section className="card">
      <div className="admin-tools">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email or school"
          aria-label="Search users"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter users">
          <option value="all">All accounts</option>
          <option value="active">Active students</option>
          <option value="banned">Banned</option>
          <option value="admin">Admins</option>
        </select>
      </div>
      {err && <p className="error">{err}</p>}
      {!data ? (
        <p className="muted">Loading…</p>
      ) : data.length === 0 ? (
        <Empty icon={<Users size={22} />} title="No accounts found">
          Try a different search.
        </Empty>
      ) : (
        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>School</th>
                <th>Signed up</th>
                <th>Last login</th>
                <th>Groups</th>
                <th>Msgs</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className={u.banned ? 'row-banned' : ''}>
                  <td>
                    <span className="who">
                      <Avatar name={u.name} src={u.avatar} size={28} />
                      <b>{u.name}</b>
                    </span>
                  </td>
                  <td>{u.email}</td>
                  <td>{u.school || '\u2014'}</td>
                  <td>{when(u.createdAt)}</td>
                  <td>{when(u.lastLogin)}</td>
                  <td>{u.groups}</td>
                  <td>{u.messages}</td>
                  <td>
                    {u.isAdmin ? (
                      <Tag>Admin</Tag>
                    ) : u.banned ? (
                      <Tag tone="amber">Banned</Tag>
                    ) : (
                      <Tag tone="green">Active</Tag>
                    )}
                    {u.banned && u.banReason && <small>{u.banReason}</small>}
                  </td>
                  <td>
                    {u.self ? (
                      <small>This is you</small>
                    ) : (
                      <div className="row-actions">
                        {u.banned ? (
                          <button className="btn btn-outline btn-sm" onClick={() => unban(u)}>
                            <RotateCcw size={14} /> Unban
                          </button>
                        ) : (
                          !u.isAdmin && (
                            <button className="btn btn-outline btn-sm" onClick={() => ban(u)}>
                              <Ban size={14} /> Ban
                            </button>
                          )
                        )}
                        {!u.isAdmin && (
                          <button className="btn btn-outline btn-sm" onClick={() => reset(u)}>
                            <KeyRound size={14} /> Reset password
                          </button>
                        )}
                        <button className="btn btn-outline btn-sm" onClick={() => role(u, !u.isAdmin)}>
                          <ShieldCheck size={14} /> {u.isAdmin ? 'Remove admin' : 'Make admin'}
                        </button>
                        {!u.isAdmin && (
                          <button className="btn btn-outline btn-sm btn-danger" onClick={() => del(u)}>
                            <Trash2 size={14} /> Delete
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
function GroupsTab({ say }) {
  const { data, err, reload } = useData('/admin/groups')
  const [open, setOpen] = useState(null)
  const delGroup = async (g) => {
    if (!window.confirm(`Delete the group \u201C${g.name}\u201D with all its chat, sessions and files?`))
      return
    try {
      await api(`/admin/groups/${g.id}`, { method: 'DELETE' })
      say('Group deleted')
      setOpen(null)
      reload()
    } catch (e) {
      say(e.message)
    }
  }
  if (err) return <p className="error">{err}</p>
  if (!data) return <p className="muted">Loading…</p>
  return (
    <section className="card">
      {data.length === 0 ? (
        <Empty icon={<MessagesSquare size={22} />} title="No groups yet">
          Groups appear here when students create them.
        </Empty>
      ) : (
        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Group</th>
                <th>Course</th>
                <th>School</th>
                <th>Created by</th>
                <th>Members</th>
                <th>Msgs</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.map((g) => (
                <GroupRow
                  key={g.id}
                  g={g}
                  open={open === g.id}
                  onToggle={() => setOpen(open === g.id ? null : g.id)}
                  onDelete={() => delGroup(g)}
                  say={say}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
function GroupRow({ g, open, onToggle, onDelete, say }) {
  const { data, reload } = useData(open ? `/admin/groups/${g.id}` : '/admin/stats', [open])
  const delMsg = async (m) => {
    if (!window.confirm('Delete this message?')) return
    try {
      await api(`/admin/messages/${m.id}`, { method: 'DELETE' })
      say('Message deleted')
      reload()
    } catch (e) {
      say(e.message)
    }
  }
  return (
    <>
      <tr>
        <td>
          <b>{g.name}</b>
        </td>
        <td>{g.course}</td>
        <td>{g.school}</td>
        <td>{g.creator}</td>
        <td>
          {g.members}/{g.capacity}
        </td>
        <td>{g.messages}</td>
        <td>{when(g.createdAt)}</td>
        <td>
          <div className="row-actions">
            <button className="btn btn-outline btn-sm" onClick={onToggle} aria-expanded={open}>
              <ChevronDown size={14} /> {open ? 'Hide' : 'Review'}
            </button>
            <button className="btn btn-outline btn-sm btn-danger" onClick={onDelete}>
              <Trash2 size={14} /> Delete
            </button>
          </div>
        </td>
      </tr>
      {open && (
        <tr className="detail-row">
          <td colSpan={8}>
            {!data || !data.members ? (
              <p className="muted">Loading…</p>
            ) : (
              <div className="admin-detail">
                <div>
                  <h4>Members ({data.members.length})</h4>
                  <ul>
                    {data.members.map((m) => (
                      <li key={m.id}>
                        {m.name} <small>{m.email}</small>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4>Recent chat</h4>
                  {data.messages.length === 0 ? (
                    <p className="muted small">No messages.</p>
                  ) : (
                    <ul className="admin-chat">
                      {data.messages.map((m) => (
                        <li key={m.id}>
                          <span>
                            <b>{m.name}</b> <small>{when(m.at)}</small>
                            {m.text}
                          </span>
                          <button
                            className="icon-btn"
                            aria-label="Delete message"
                            title="Delete message"
                            onClick={() => delMsg(m)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  )
}
function LogTab() {
  const { data, err } = useData('/admin/log')
  if (err) return <p className="error">{err}</p>
  if (!data) return <p className="muted">Loading…</p>
  return (
    <section className="card">
      {data.length === 0 ? (
        <Empty icon={<ScrollText size={22} />} title="Nothing yet">
          Admin actions are recorded here.
        </Empty>
      ) : (
        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Target</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {data.map((l) => (
                <tr key={l.id}>
                  <td>{when(l.at)}</td>
                  <td>{l.admin}</td>
                  <td>
                    <b>{l.action}</b>
                  </td>
                  <td>{l.target}</td>
                  <td>{l.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
