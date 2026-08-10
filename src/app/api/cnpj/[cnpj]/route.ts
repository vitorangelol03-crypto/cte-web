import { createClient } from '@/lib/supabase/server'

export const maxDuration = 15

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cnpj: string }> }
) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: 'Nao autorizado' }, { status: 401 })

  const { cnpj } = await params
  const digits = (cnpj || '').replace(/\D/g, '')
  if (digits.length !== 14) {
    return Response.json({ error: 'CNPJ deve ter 14 dígitos' }, { status: 400 })
  }

  try {
    const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`, {
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) {
      if (res.status === 404) {
        return Response.json({ error: 'CNPJ não encontrado na Receita' }, { status: 404 })
      }
      return Response.json({ error: `Erro BrasilAPI (${res.status})` }, { status: 502 })
    }
    const raw = await res.json()
    return Response.json({
      cnpj: digits,
      razao_social: raw.razao_social || '',
      nome_fantasia: raw.nome_fantasia || '',
      logradouro: raw.logradouro || '',
      numero: raw.numero || '',
      complemento: raw.complemento || '',
      bairro: raw.bairro || '',
      municipio: raw.municipio || '',
      uf: raw.uf || '',
      cep: (raw.cep || '').replace(/\D/g, ''),
      natureza_juridica: raw.natureza_juridica || '',
      porte: raw.porte || '',
      situacao_cadastral: raw.descricao_situacao_cadastral || '',
      codigo_ibge: raw.codigo_ibge ? String(raw.codigo_ibge) : '',
      email: raw.email || '',
      telefone: raw.ddd_telefone_1 ? `${raw.ddd_telefone_1}` : '',
      data_abertura: raw.data_inicio_atividade || '',
    })
  } catch (e) {
    return Response.json({
      error: `Falha ao consultar CNPJ: ${e instanceof Error ? e.message : ''}`,
    }, { status: 502 })
  }
}
