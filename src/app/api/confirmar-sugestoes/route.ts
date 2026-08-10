import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const body = await request.json() as { lote_id?: string; tipos_selecionados?: string[] }
  if (!body.lote_id || !body.tipos_selecionados?.length) {
    return Response.json({ error: 'lote_id e tipos_selecionados obrigatórios' }, { status: 400 })
  }

  const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
  const res = await fetch(`${fastApiUrl}/confirmar-sugestoes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      lote_id: body.lote_id,
      tipos_selecionados: body.tipos_selecionados,
    }),
    signal: AbortSignal.timeout(30000),
  })
  const data = await res.json()
  if (!res.ok) return Response.json({ error: data.detail || 'Erro ao confirmar' }, { status: res.status })
  return Response.json(data)
}
