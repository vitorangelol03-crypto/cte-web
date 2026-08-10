import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json() as { entrega_ids?: string[]; motivo?: string }
  if (!body.entrega_ids?.length || !body.motivo) {
    return Response.json({ error: 'entrega_ids e motivo obrigatórios' }, { status: 400 })
  }

  const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
  const res = await fetch(`${fastApiUrl}/entregas/rejeitar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  })
  const data = await res.json()
  if (!res.ok) return Response.json({ error: data.detail || 'Erro' }, { status: res.status })
  return Response.json(data)
}
