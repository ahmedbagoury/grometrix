import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readConfig, type AppConfig } from './config'
import { createLocalRepository } from '@/data/local'
import { createSupabaseClient, createSupabaseRepository } from '@/data/supabase'
import type { Repository } from '@/data/repository'
import { DEMO_USERS } from '@/data/demoSeed'
import type { AppUser, Role } from '@/domain/types'

interface SessionValue {
  config: AppConfig
  user: AppUser | null
  repo: Repository | null
  loading: boolean
  error: string | null
  demoUsers: AppUser[]
  signInDemo: (userId: string) => void
  signIn: (email: string, password: string, remember?: boolean) => Promise<void>
  signOut: () => Promise<void>
  /** Ends every session this account has, on every device. */
  signOutEverywhere: () => Promise<void>
}

const SessionContext = createContext<SessionValue | null>(null)

const DEMO_SESSION_KEY = 'grometrix.demo.session'
/** 'yes' keeps the session after the browser closes; 'no' ends it with the tab session. */
const REMEMBER_KEY = 'grometrix.remember'
const SESSION_OPEN_KEY = 'grometrix.session-open'
/** A session left untouched for this long is ended, so a lost phone stops being a way in. */
const LAST_ACTIVE_KEY = 'grometrix.last-active'
const IDLE_DAYS = 30
const IDLE_MS = IDLE_DAYS * 24 * 60 * 60 * 1000

async function loadSupabaseProfile(client: SupabaseClient): Promise<AppUser | null> {
  const { data: auth } = await client.auth.getUser()
  const authUser = auth.user
  if (!authUser) return null

  const [{ data: roleRow }, { data: profile }] = await Promise.all([
    client.from('user_roles').select('role').eq('user_id', authUser.id).maybeSingle(),
    client.from('profiles').select('full_name, email').eq('id', authUser.id).maybeSingle(),
  ])

  const role = ((roleRow?.role as Role | undefined) ?? 'client') as Role
  let clientId: string | null = null
  if (role === 'client') {
    const { data: clientRow } = await client
      .from('clients')
      .select('id')
      .eq('owner_user_id', authUser.id)
      .maybeSingle()
    clientId = (clientRow?.id as string | undefined) ?? null
  }

  return {
    id: authUser.id,
    email: (profile?.email as string | undefined) ?? authUser.email ?? '',
    fullName: (profile?.full_name as string | undefined) ?? authUser.email ?? 'User',
    role,
    clientId,
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const config = useMemo(() => readConfig(), [])
  const supabase = useMemo(
    () => (config.mode === 'supabase' ? createSupabaseClient(config.supabaseUrl, config.supabaseAnonKey) : null),
    [config],
  )

  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) {
      // Demo mode keeps the chosen demo identity for the tab session only.
      try {
        const stored = sessionStorage.getItem(DEMO_SESSION_KEY)
        if (stored) {
          const match = DEMO_USERS.find((candidate) => candidate.id === stored)
          if (match) setUser(match)
        }
      } catch {
        // sessionStorage unavailable: start signed out.
      }
      setLoading(false)
      return
    }

    let active = true
    void (async () => {
      try {
        // "Remember me" off means the session lasts one browser session, not one
        // tab: the marker lives in sessionStorage, which a closed browser drops.
        let remember = 'yes'
        let open = false
        try {
          remember = localStorage.getItem(REMEMBER_KEY) ?? 'yes'
          open = sessionStorage.getItem(SESSION_OPEN_KEY) === '1'
          sessionStorage.setItem(SESSION_OPEN_KEY, '1')
        } catch {
          // Storage unavailable: keep the Supabase default, which persists.
        }
        if (remember === 'no' && !open) {
          await supabase.auth.signOut()
          if (active) setUser(null)
          return
        }
        let lastActive = 0
        try {
          lastActive = Number(localStorage.getItem(LAST_ACTIVE_KEY) ?? '0')
        } catch {
          // Storage unavailable: skip the idle check rather than lock a working session.
        }
        if (lastActive > 0 && Date.now() - lastActive > IDLE_MS) {
          await supabase.auth.signOut({ scope: 'global' })
          try {
            localStorage.removeItem(LAST_ACTIVE_KEY)
          } catch {
            // Ignore.
          }
          if (active) setUser(null)
          return
        }
        const profile = await loadSupabaseProfile(supabase)
        if (active) setUser(profile)
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not restore the session.')
      } finally {
        if (active) setLoading(false)
      }
    })()

    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setUser(null)
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [supabase])

  const repo = useMemo<Repository | null>(() => {
    if (!user) return null
    if (config.mode === 'supabase' && supabase) return createSupabaseRepository(supabase, user)
    return createLocalRepository(user)
  }, [user, config.mode, supabase])

  const signInDemo = useCallback((userId: string) => {
    const match = DEMO_USERS.find((candidate) => candidate.id === userId)
    if (!match) return
    try {
      sessionStorage.setItem(DEMO_SESSION_KEY, match.id)
    } catch {
      // Ignore storage failures; the session still works for this render tree.
    }
    setUser(match)
  }, [])

  const signIn = useCallback(
    async (email: string, password: string, remember = true) => {
      if (!supabase) throw new Error('Sign-in needs a Supabase project. This build runs in demo mode.')
      setError(null)
      try {
        localStorage.setItem(REMEMBER_KEY, remember ? 'yes' : 'no')
        sessionStorage.setItem(SESSION_OPEN_KEY, '1')
      } catch {
        // Storage unavailable: the Supabase default still applies.
      }
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
      if (authError) throw new Error(authError.message)
      const profile = await loadSupabaseProfile(supabase)
      if (!profile) throw new Error('Signed in, but no profile or role is assigned to this account yet.')
      setUser(profile)
    },
    [supabase],
  )

  // Any use of the app counts as activity, recorded at most once a minute.
  useEffect(() => {
    if (!user) return
    let last = 0
    const touch = () => {
      const now = Date.now()
      if (now - last < 60_000) return
      last = now
      try {
        localStorage.setItem(LAST_ACTIVE_KEY, String(now))
      } catch {
        // Ignore storage failures.
      }
    }
    touch()
    const events = ['pointerdown', 'keydown', 'visibilitychange'] as const
    for (const event of events) document.addEventListener(event, touch)
    return () => {
      for (const event of events) document.removeEventListener(event, touch)
    }
  }, [user])

  const signOutEverywhere = useCallback(async () => {
    if (supabase) await supabase.auth.signOut({ scope: 'global' })
    try {
      localStorage.removeItem(LAST_ACTIVE_KEY)
    } catch {
      // Ignore.
    }
    setUser(null)
  }, [supabase])

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut()
    try {
      sessionStorage.removeItem(DEMO_SESSION_KEY)
    } catch {
      // Ignore.
    }
    setUser(null)
  }, [supabase])

  const value: SessionValue = {
    config,
    user,
    repo,
    loading,
    error,
    demoUsers: DEMO_USERS,
    signInDemo,
    signIn,
    signOut,
    signOutEverywhere,
  }

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionValue {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSession must be used inside SessionProvider')
  return context
}

export function useRepository(): Repository {
  const { repo } = useSession()
  if (!repo) throw new Error('No repository available: sign in first.')
  return repo
}
