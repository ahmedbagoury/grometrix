export interface AppConfig {
  supabaseUrl: string
  supabaseAnonKey: string
  aiFunctionUrl: string
  mode: 'demo' | 'supabase'
}

export function readConfig(): AppConfig {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()
  const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim()
  const aiFunctionUrl = (import.meta.env.VITE_AI_FUNCTION_URL ?? '').trim()
  const configured = supabaseUrl.length > 0 && supabaseAnonKey.length > 0
  return {
    supabaseUrl,
    supabaseAnonKey,
    aiFunctionUrl,
    mode: configured ? 'supabase' : 'demo',
  }
}
