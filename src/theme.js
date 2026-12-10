import { useEffect, useState } from 'react'
const KEY = 'studycircle-theme'
export function getTheme() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {}
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme
}
export function useTheme() {
  const [theme, setTheme] = useState(getTheme)
  useEffect(() => {
    applyTheme(theme)
    const sync = () => setTheme(getTheme())
    window.addEventListener('studycircle-theme', sync)
    return () => window.removeEventListener('studycircle-theme', sync)
  }, [theme])
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(KEY, next)
    } catch {}
    applyTheme(next)
    setTheme(next)
    window.dispatchEvent(new Event('studycircle-theme'))
  }
  return [theme, toggle]
}
