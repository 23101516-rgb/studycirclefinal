import express from 'express'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { db, now, UPLOAD_DIR } from './db.js'
export function createAdminRouter({ HttpError, wrap }) {
  const r = express.Router()
  r.use((req, _res, next) => (req.user.is_admin ? next() : next(new HttpError(403, 'Admins only.'))))
  const log = (req, action, target = '', detail = '') =>
    db
      .prepare(
        'INSERT INTO admin_log (admin_id,admin_name,action,target,detail,created_at) VALUES (?,?,?,?,?,?)',
      )
      .run(req.user.id, req.user.name, action, target, detail, now())
  const label = (u) => `${u.name} <${u.email}>`
  const targetUser = (req) => {
    const u = db.prepare('SELECT * FROM users WHERE id=?').get(Number(req.params.id))
    if (!u) throw new HttpError(404, 'User not found.')
    if (u.id === req.user.id) throw new HttpError(400, "You can't do that to your own account.")
    return u
  }
  const notAdmin = (u) => {
    if (u.is_admin) throw new HttpError(400, 'Remove this person\u2019s admin rights first.')
  }
  const removeGroupFiles = (gid) => {
    for (const it of db
      .prepare('SELECT stored_name FROM items WHERE group_id=? AND stored_name IS NOT NULL')
      .all(gid)) {
      fs.rm(path.join(UPLOAD_DIR, it.stored_name), () => {})
    }
  }
  r.get(
    '/stats',
    wrap((_req, res) => {
      const n = (sql, ...a) => db.prepare(sql).get(...a).c
      const since7 = new Date(Date.now() - 7 * 864e5).toISOString()
      const since14 = new Date(Date.now() - 13 * 864e5).toISOString().slice(0, 10)
      const rows = db
        .prepare(
          'SELECT substr(created_at,1,10) d, COUNT(*) c FROM users WHERE is_admin=0 AND created_at >= ? GROUP BY d',
        )
        .all(since14)
      const byDay = new Map(rows.map((x) => [x.d, x.c]))
      const signups = Array.from({ length: 14 }, (_, i) => {
        const d = new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10)
        return { date: d, count: byDay.get(d) || 0 }
      })
      res.json({
        users: n('SELECT COUNT(*) c FROM users WHERE is_admin=0'),
        newThisWeek: n('SELECT COUNT(*) c FROM users WHERE is_admin=0 AND created_at >= ?', since7),
        activeThisWeek: n('SELECT COUNT(*) c FROM users WHERE is_admin=0 AND last_login_at >= ?', since7),
        banned: n('SELECT COUNT(*) c FROM users WHERE banned=1'),
        admins: n('SELECT COUNT(*) c FROM users WHERE is_admin=1'),
        groups: n('SELECT COUNT(*) c FROM groups'),
        messages: n('SELECT COUNT(*) c FROM messages'),
        sessions: n('SELECT COUNT(*) c FROM sessions'),
        files: n('SELECT COUNT(*) c FROM items'),
        signups,
      })
    }),
  )
  r.get(
    '/users',
    wrap((req, res) => {
      const q = String(req.query.q || '')
        .trim()
        .toLowerCase()
      const status = String(req.query.status || 'all')
      let rows = db
        .prepare(
          `SELECT u.id,u.name,u.avatar,u.email,u.school,u.year,u.created_at,u.last_login_at,u.banned,u.ban_reason,u.banned_at,u.is_admin,
      (SELECT COUNT(*) FROM members m WHERE m.user_id=u.id) AS groups,
      (SELECT COUNT(*) FROM messages x WHERE x.user_id=u.id) AS messages
      FROM users u ORDER BY u.id DESC`,
        )
        .all()
      if (q)
        rows = rows.filter((u) =>
          [u.name, u.email, u.school].some((v) => String(v).toLowerCase().includes(q)),
        )
      if (status === 'banned') rows = rows.filter((u) => u.banned)
      if (status === 'active') rows = rows.filter((u) => !u.banned && !u.is_admin)
      if (status === 'admin') rows = rows.filter((u) => u.is_admin)
      res.json(
        rows.map((u) => ({
          id: String(u.id),
          name: u.name,
          email: u.email,
          school: u.school,
          year: u.year,
          avatar: u.avatar || '',
          createdAt: u.created_at,
          lastLogin: u.last_login_at,
          banned: !!u.banned,
          banReason: u.ban_reason,
          isAdmin: !!u.is_admin,
          groups: u.groups,
          messages: u.messages,
          self: u.id === req.user.id,
        })),
      )
    }),
  )
  r.post(
    '/users/:id/ban',
    wrap((req, res) => {
      const u = targetUser(req)
      notAdmin(u)
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim().slice(0, 200) : ''
      db.prepare('UPDATE users SET banned=1, ban_reason=?, banned_at=? WHERE id=?').run(reason, now(), u.id)
      log(req, 'Banned user', label(u), reason)
      res.json({ ok: true })
    }),
  )
  r.post(
    '/users/:id/unban',
    wrap((req, res) => {
      const u = targetUser(req)
      db.prepare("UPDATE users SET banned=0, ban_reason='', banned_at=NULL WHERE id=?").run(u.id)
      log(req, 'Unbanned user', label(u))
      res.json({ ok: true })
    }),
  )
  r.post(
    '/users/:id/admin',
    wrap((req, res) => {
      const u = targetUser(req)
      const make = !!req.body.admin
      if (make && u.banned) throw new HttpError(400, 'Unban this user before making them an admin.')
      db.prepare('UPDATE users SET is_admin=? WHERE id=?').run(make ? 1 : 0, u.id)
      log(req, make ? 'Made admin' : 'Removed admin', label(u))
      res.json({ ok: true })
    }),
  )
  r.post(
    '/users/:id/reset-password',
    wrap((req, res) => {
      const u = targetUser(req)
      notAdmin(u)
      const password = crypto.randomBytes(6).toString('base64url')
      db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(bcrypt.hashSync(password, 10), u.id)
      log(req, 'Reset password', label(u))
      res.json({ password })
    }),
  )
  r.delete(
    '/users/:id',
    wrap((req, res) => {
      const u = targetUser(req)
      notAdmin(u)
      db.prepare('DELETE FROM users WHERE id=?').run(u.id)
      log(req, 'Deleted user', label(u))
      res.status(204).end()
    }),
  )
  r.get(
    '/groups',
    wrap((_req, res) => {
      const rows = db
        .prepare(
          `SELECT g.*,
      (SELECT COUNT(*) FROM members m WHERE m.group_id=g.id) AS members,
      (SELECT COUNT(*) FROM messages x WHERE x.group_id=g.id) AS messages,
      (SELECT name FROM users u WHERE u.id=g.created_by) AS creator
      FROM groups g ORDER BY g.id DESC`,
        )
        .all()
      res.json(
        rows.map((g) => ({
          id: String(g.id),
          name: g.name,
          course: g.course,
          school: g.school,
          goal: g.goal,
          capacity: g.capacity,
          members: g.members,
          messages: g.messages,
          creator: g.creator || '\u2014',
          createdAt: g.created_at,
        })),
      )
    }),
  )
  r.get(
    '/groups/:id',
    wrap((req, res) => {
      const g = db.prepare('SELECT * FROM groups WHERE id=?').get(Number(req.params.id))
      if (!g) throw new HttpError(404, 'Group not found.')
      const members = db
        .prepare(
          'SELECT u.id,u.name,u.email FROM members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY m.joined_at',
        )
        .all(g.id)
      const messages = db
        .prepare(
          'SELECT m.id,m.text,m.created_at,u.name FROM messages m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY m.id DESC LIMIT 100',
        )
        .all(g.id)
      res.json({
        id: String(g.id),
        name: g.name,
        course: g.course,
        school: g.school,
        members: members.map((m) => ({ id: String(m.id), name: m.name, email: m.email })),
        messages: messages
          .reverse()
          .map((m) => ({ id: String(m.id), name: m.name, text: m.text, at: m.created_at })),
      })
    }),
  )
  r.delete(
    '/groups/:id',
    wrap((req, res) => {
      const g = db.prepare('SELECT * FROM groups WHERE id=?').get(Number(req.params.id))
      if (!g) throw new HttpError(404, 'Group not found.')
      removeGroupFiles(g.id)
      db.prepare('DELETE FROM groups WHERE id=?').run(g.id)
      log(req, 'Deleted group', `${g.name} (${g.course})`)
      res.status(204).end()
    }),
  )
  r.delete(
    '/messages/:id',
    wrap((req, res) => {
      const m = db
        .prepare(
          'SELECT m.*, u.name uname, g.name gname FROM messages m JOIN users u ON u.id=m.user_id JOIN groups g ON g.id=m.group_id WHERE m.id=?',
        )
        .get(Number(req.params.id))
      if (!m) throw new HttpError(404, 'Message not found.')
      db.prepare('DELETE FROM messages WHERE id=?').run(m.id)
      log(req, 'Deleted message', `${m.uname} in ${m.gname}`, m.text.slice(0, 80))
      res.status(204).end()
    }),
  )
  r.get(
    '/log',
    wrap((_req, res) => {
      res.json(
        db
          .prepare('SELECT * FROM admin_log ORDER BY id DESC LIMIT 200')
          .all()
          .map((l) => ({
            id: String(l.id),
            admin: l.admin_name,
            action: l.action,
            target: l.target,
            detail: l.detail,
            at: l.created_at,
          })),
      )
    }),
  )
  return r
}
