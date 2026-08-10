import { createClient } from '@/lib/supabase/server'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const { id } = await params

  const { data: prog } = await supabase
    .from('job_progresso')
    .select('*')
    .eq('job_id', id)
    .maybeSingle()

  const { data: chunks } = await supabase
    .from('job_chunks')
    .select('status')
    .eq('job_id', id)

  const agg: Record<string, number> = { aguardando: 0, processando: 0, concluido: 0, erro: 0 }
  for (const c of chunks || []) agg[c.status] = (agg[c.status] || 0) + 1

  return Response.json({
    ...(prog || {}),
    chunks_por_status: agg,
  })
}
