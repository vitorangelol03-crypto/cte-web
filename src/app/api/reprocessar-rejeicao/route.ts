import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json() as { doc_id?: string }
  if (!body.doc_id) {
    return Response.json({ error: 'doc_id obrigatório' }, { status: 400 })
  }

  const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
  const res = await fetch(`${fastApiUrl}/reprocessar-rejeicao/${body.doc_id}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(60000),
  })
  const data = await res.json()
  if (!res.ok) return Response.json({ error: data.detail || 'Erro' }, { status: res.status })
  return Response.json(data)
}
