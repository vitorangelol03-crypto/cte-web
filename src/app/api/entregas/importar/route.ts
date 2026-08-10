import { createClient } from '@/lib/supabase/server'

export const maxDuration = 300

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json() as { lote_id?: string }
  if (!body.lote_id) {
    return Response.json({ error: 'lote_id obrigatório' }, { status: 400 })
  }

  const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
  const res = await fetch(`${fastApiUrl}/importar-entregas/${body.lote_id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(290000),
  })
  const data = await res.json()
  if (!res.ok) return Response.json({ error: data.detail || 'Erro na importação' }, { status: res.status })
  return Response.json(data)
}
