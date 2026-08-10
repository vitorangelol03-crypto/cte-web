import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return Response.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const { data: usuario } = await supabase
      .from('usuarios')
      .select('empresa_id')
      .eq('id', user.id)
      .single()

    if (!usuario?.empresa_id) {
      return Response.json({ error: 'Usuário não vinculado a empresa' }, { status: 400 })
    }

    const body = await request.json()
    const { cte_id, justificativa } = body

    if (!cte_id || !justificativa?.trim()) {
      return Response.json({ error: 'cte_id e justificativa são obrigatórios' }, { status: 400 })
    }

    if (justificativa.trim().length < 15) {
      return Response.json({ error: 'Justificativa deve ter no mínimo 15 caracteres' }, { status: 400 })
    }

    const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
    const res = await fetch(`${fastApiUrl}/cancelar-cte`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cte_id,
        justificativa: justificativa.trim(),
      }),
    })

    const data = await res.json()
    if (!res.ok) {
      return Response.json({ error: data.detail || 'Erro ao cancelar CT-e' }, { status: res.status })
    }

    return Response.json(data)
  } catch (error: any) {
    console.error('Cancelar CT-e error:', error)
    return Response.json({ error: error.message || 'Erro interno' }, { status: 500 })
  }
}
