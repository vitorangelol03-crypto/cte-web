import { createClient } from '@/lib/supabase/server'

export const maxDuration = 120

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const { data: usuario } = await supabase
    .from('usuarios')
    .select('empresa_id')
    .eq('id', user.id)
    .single()
  if (!usuario?.empresa_id) {
    return Response.json({ error: 'Sem empresa vinculada' }, { status: 400 })
  }

  const body = (await request.json().catch(() => ({}))) as { lote_id?: string }
  const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
  const res = await fetch(`${fastApiUrl}/analisar-oportunidades-fiscais`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      empresa_id: usuario.empresa_id,
      lote_id: body.lote_id,
    }),
    signal: AbortSignal.timeout(115000),
  })
  const data = await res.json()
  if (!res.ok) return Response.json({ error: data.detail || 'Erro' }, { status: res.status })
  return Response.json(data)
}
