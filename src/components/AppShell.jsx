import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Search, UserRound, LogOut, Users, ShieldCheck } from 'lucide-react'
import { useStore } from '../store'
import { Logo, Avatar, ThemeToggle } from './ui'
import { isMember } from '../lib/match'
export default function AppShell() {
  const { state, dispatch } = useStore()
  const nav = useNavigate()
  const mine = state.groups.filter((g) => isMember(g))
  const link = ({ isActive }) => `side-link ${isActive ? 'active' : ''}`
  return (
    <div className="shell">
      <aside className="side">
        <Logo to="/app" />
        <nav className="side-nav" aria-label="Main">
          {!state.user.isAdmin && (
            <NavLink end to="/app" className={link}>
              <LayoutDashboard size={17} /> Dashboard
            </NavLink>
          )}
          {!state.user.isAdmin && (
            <NavLink to="/app/find" className={link}>
              <Search size={17} /> Find groups
            </NavLink>
          )}
          {!state.user.isAdmin && (
            <NavLink to="/app/profile" className={link}>
              <UserRound size={17} /> My profile
            </NavLink>
          )}
          {state.user.isAdmin && (
            <NavLink to="/app/admin" className={link}>
              <ShieldCheck size={17} /> Admin
            </NavLink>
          )}
        </nav>
        {!state.user.isAdmin && (
          <div className="side-section">
            <p className="eyebrow">My groups</p>
            {mine.length === 0 && <p className="muted small">None yet. Try “Find groups”.</p>}
            {mine.map((g) => (
              <NavLink key={g.id} to={`/app/groups/${g.id}`} className={link}>
                <Users size={16} />
                <span className="side-group">
                  {g.name}
                  <small>{g.course}</small>
                </span>
              </NavLink>
            ))}
          </div>
        )}
        <div className="side-user">
          {(() => {
            const who = (
              <>
                <Avatar name={state.user.name} src={state.user.avatar} size={34} />
                <div>
                  <strong>{state.user.name}</strong>
                  <small>
                    {state.user.isAdmin ? 'Administrator' : state.user.school || 'Add your school'}
                  </small>
                </div>
              </>
            )
            return state.user.isAdmin ? (
              <div className="side-me">{who}</div>
            ) : (
              <NavLink
                to="/app/profile"
                className="side-me"
                title="Open my profile"
                aria-label="Open my profile"
              >
                {who}
              </NavLink>
            )
          })()}
          <ThemeToggle />
          {state.user.isAdmin && (
            <button
              className="icon-btn"
              aria-label="Log out"
              title="Log out"
              onClick={() => {
                dispatch({ type: 'logout' })
                nav('/')
              }}
            >
              <LogOut size={17} />
            </button>
          )}
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
