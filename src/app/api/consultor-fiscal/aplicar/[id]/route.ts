import { createClient } from '@/lib/supabase/server'

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const { id } = await params
  const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
  const res = await fetch(`${fastApiUrl}/aplicar-oportunidade/${id}`, {
    method: 'POST',
    signal: AbortSignal.timeout(30000),
  })
  const data = await res.json()
  if (!res.ok) return Response.json({ error: data.detail || 'Erro' }, { status: res.status })
  return Response.json(data)
}
