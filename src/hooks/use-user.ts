'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { User } from '@supabase/supabase-js'

interface UserProfile {
  id: string
  nome: string
  email: string
  role: 'super_admin' | 'admin_empresa' | 'operador' | 'viewer'
  empresa_id: string | null
  empresa_nome?: string
}

export function useUser() {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  useEffect(() => {
    async function getUser() {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)

      if (user) {
        const { data: profile } = await supabase
          .from('usuarios')
          .select('id, nome, email, role, empresa_id')
          .eq('id', user.id)
          .single()

        if (profile) {
          let empresa_nome = ''
          if (profile.empresa_id) {
            const { data: empresa } = await supabase
              .from('empresas')
              .select('razao_social')
              .eq('id', profile.empresa_id)
              .single()
            empresa_nome = empresa?.razao_social || ''
          }
          setProfile({ ...profile, empresa_nome })
        }
      }

      setLoading(false)
    }

    getUser()

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setUser(session?.user ?? null)
        if (!session?.user) {
          setProfile(null)
        }
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  return { user, profile, loading }
}
