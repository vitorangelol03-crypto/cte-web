import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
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

    const { searchParams } = new URL(request.url)
    const cteId = searchParams.get('cte_id')

    if (!cteId) {
      return Response.json({ error: 'cte_id é obrigatório' }, { status: 400 })
    }

    const fastApiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'
    const res = await fetch(
      `${fastApiUrl}/dacte/${cteId}`,
    )

    if (!res.ok) {
      const errData = await res.json().catch(() => ({ detail: 'Erro ao gerar DACTE' }))
      return Response.json({ error: errData.detail || 'Erro ao gerar DACTE' }, { status: res.status })
    }

    const pdfBytes = await res.arrayBuffer()
    const filename = res.headers.get('content-disposition')?.split('filename=')[1] || 'DACTE.pdf'

    return new Response(pdfBytes, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename=${filename}`,
      },
    })
  } catch (error: any) {
    console.error('DACTE error:', error)
    return Response.json({ error: error.message || 'Erro interno' }, { status: 500 })
  }
}
