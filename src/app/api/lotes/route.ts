import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60

interface LotePayload {
  storage_path: string
  nome_arquivo: string
  tipo_arquivo: string
  tamanho_bytes: number
  chave_cte_original?: string
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ message: 'Nao autorizado' }, { status: 401 })
    }

    // Get user's empresa_id
    const { data: usuario } = await supabase
      .from('usuarios')
      .select('empresa_id')
      .eq('id', user.id)
      .single()

    if (!usuario?.empresa_id) {
      return NextResponse.json(
        { message: 'Usuario nao vinculado a uma empresa' },
        { status: 400 }
      )
    }

    const body = (await request.json()) as LotePayload

    if (!body.storage_path || !body.nome_arquivo || !body.tipo_arquivo) {
      return NextResponse.json(
        { message: 'Campos obrigatorios: storage_path, nome_arquivo, tipo_arquivo' },
        { status: 400 }
      )
    }

    // Validate file type
    const allowedExtensions = ['xlsx', 'csv', 'pdf', 'txt']

    if (!allowedExtensions.includes(body.tipo_arquivo)) {
      return NextResponse.json(
        { message: 'Tipo de arquivo nao suportado. Use: XLSX, CSV, PDF, TXT' },
        { status: 400 }
      )
    }

    // Verify file exists in storage
    const { data: fileCheck } = await supabase.storage
      .from('arquivos-lotes')
      .createSignedUrl(body.storage_path, 10)

    if (!fileCheck) {
      return NextResponse.json(
        { message: 'Arquivo nao encontrado no storage' },
        { status: 400 }
      )
    }

    // Build ia_analise with extra metadata from frontend
    const iaAnalise: Record<string, string> = {}
    if (body.chave_cte_original) {
      iaAnalise.chave_cte_original = body.chave_cte_original
    }

    // Create lote record
    const { data: lote, error: loteError } = await supabase
      .from('lotes')
      .insert({
        empresa_id: usuario.empresa_id,
        usuario_id: user.id,
        nome_arquivo: body.nome_arquivo,
        storage_path: body.storage_path,
        tamanho_bytes: body.tamanho_bytes || 0,
        tipo_arquivo: body.tipo_arquivo,
        status: 'aguardando',
        total_registros: 0,
        processados: 0,
        erros: 0,
        aprovados: 0,
        ia_analise: iaAnalise,
      })
      .select('id')
      .single()

    if (loteError || !lote) {
      console.error('Lote error:', loteError)
      return NextResponse.json(
        { message: 'Erro ao criar registro do lote' },
        { status: 500 }
      )
    }

    // Trigger processing on FastAPI backend (await to prevent GC)
    const fastapiUrl = process.env.FASTAPI_URL || 'http://localhost:8001'

    try {
      const triggerResponse = await fetch(`${fastapiUrl}/processar-lote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lote_id: lote.id }),
        signal: AbortSignal.timeout(10000),
      })
      if (!triggerResponse.ok) {
        console.error('FastAPI trigger failed:', triggerResponse.status, await triggerResponse.text())
      }
    } catch (err) {
      console.error('Failed to trigger FastAPI processing:', err)
    }

    return NextResponse.json({ lote_id: lote.id })
  } catch (error) {
    console.error('API error:', error)
    return NextResponse.json(
      { message: 'Erro interno do servidor' },
      { status: 500 }
    )
  }
}
