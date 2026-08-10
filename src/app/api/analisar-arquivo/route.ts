import { createClient } from '@/lib/supabase/server'

export const maxDuration = 60

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json() as { lote_id?: string }
  if (!body.lote_id) {
    return Response.json({ error: 'lote_id obrigatório' }, { status: 400 })
  }

  const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
  const res = await fetch(`${fastApiUrl}/analisar-arquivo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lote_id: body.lote_id }),
    signal: AbortSignal.timeout(55000),
  })
  const data = await res.json()
  if (!res.ok) return Response.json({ error: data.detail || 'Erro na análise' }, { status: res.status })
  return Response.json(data)
}
