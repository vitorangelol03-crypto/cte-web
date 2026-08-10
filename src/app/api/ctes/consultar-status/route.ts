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
    const { cte_id } = body

    if (!cte_id) {
      return Response.json({ error: 'cte_id é obrigatório' }, { status: 400 })
    }

    const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
    const res = await fetch(`${fastApiUrl}/consultar-status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cte_id,
      }),
    })

    const data = await res.json()
    if (!res.ok) {
      return Response.json({ error: data.detail || 'Erro ao consultar status' }, { status: res.status })
    }

    return Response.json(data)
  } catch (error: any) {
    console.error('Consultar status error:', error)
    return Response.json({ error: error.message || 'Erro interno' }, { status: 500 })
  }
}
