import { createClient } from '@/lib/supabase/server'
import { GoogleGenerativeAI } from '@google/generative-ai'

export const maxDuration = 30

const SYSTEM_PROMPT = `Voce e um assistente especialista em CT-e (Conhecimento de Transporte Eletronico) integrado ao sistema "CT-e Inteligente".

Voce tem acesso aos dados reais da empresa do usuario. Use esses dados para responder com precisao.

Suas competencias:
- Legislacao fiscal de transporte (ICMS, CFOP, CST, RICMS)
- Emissao, cancelamento e correcao de CT-e
- Erros SEFAZ (codigos de rejeicao)
- Diferimento ICMS (CST 51, Art. 314/315 RICMS/SP)
- Redespacho e subcontratacao (tpServ=2, CFOP 5351/6351)
- Operacoes com a Shopee/SHPX Logistica

Regras:
- Responda sempre em portugues do Brasil
- Seja direto e objetivo
- Use markdown para formatacao (negrito, listas, codigo)
- Quando mencionar dados do banco, cite numeros exatos
- Se nao souber algo, diga que nao sabe
- Nao invente dados que nao estejam no contexto fornecido`

interface ChatRequest {
  mensagem: string
  conversa_id?: string
  cte_id?: string
}

async function buscarContexto(supabase: Awaited<ReturnType<typeof createClient>>, empresaId: string, cteId?: string) {
  const contexto: Record<string, unknown> = {}

  // Metricas gerais — `ctes` foi migrada para `documentos` (filter tipo_doc='CTE');
  // count='estimated' evita statement_timeout em volume alto.
  const { count: totalCtes } = await supabase
    .from('documentos')
    .select('*', { count: 'estimated', head: true })
    .eq('empresa_id', empresaId)
    .eq('tipo_doc', 'CTE')

  const { count: autorizados } = await supabase
    .from('documentos')
    .select('*', { count: 'estimated', head: true })
    .eq('empresa_id', empresaId)
    .eq('tipo_doc', 'CTE')
    .eq('status', 'autorizado')

  const { count: erros } = await supabase
    .from('documentos')
    .select('*', { count: 'estimated', head: true })
    .eq('empresa_id', empresaId)
    .eq('tipo_doc', 'CTE')
    .in('status', ['erro_sefaz', 'erro_validacao', 'rejeicao', 'denegado'])

  const { count: rejeitados } = await supabase
    .from('documentos')
    .select('*', { count: 'estimated', head: true })
    .eq('empresa_id', empresaId)
    .eq('tipo_doc', 'CTE')
    .eq('status', 'rejeicao')

  const { count: pendentes } = await supabase
    .from('documentos')
    .select('*', { count: 'estimated', head: true })
    .eq('empresa_id', empresaId)
    .eq('tipo_doc', 'CTE')
    .in('status', ['pendente', 'enviado', 'rascunho'])

  contexto.metricas = {
    total_ctes: totalCtes || 0,
    autorizados: autorizados || 0,
    erros: erros || 0,
    rejeitados: rejeitados || 0,
    pendentes: pendentes || 0,
  }

  // Ultimos 5 CT-es (tabela documentos com filtro tipo_doc='CTE')
  const { data: ultimosCtes } = await supabase
    .from('documentos')
    .select('id, numero, status, valor_total, codigo_retorno, mensagem_retorno, dados, created_at')
    .eq('empresa_id', empresaId)
    .eq('tipo_doc', 'CTE')
    .order('created_at', { ascending: false })
    .limit(5)

  contexto.ultimos_ctes = ultimosCtes || []

  // Empresa
  const { data: empresa } = await supabase
    .from('empresas')
    .select('razao_social, cnpj, uf, municipio')
    .eq('id', empresaId)
    .single()

  contexto.empresa = empresa

  // CT-e especifico se solicitado
  if (cteId) {
    const { data: cte } = await supabase
      .from('documentos')
      .select('*')
      .eq('id', cteId)
      .eq('empresa_id', empresaId)
      .eq('tipo_doc', 'CTE')
      .maybeSingle()

    if (cte) {
      contexto.cte_consultado = cte
    }
  }

  return contexto
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return Response.json({ error: 'Nao autorizado' }, { status: 401 })
    }

    const { data: usuario } = await supabase
      .from('usuarios')
      .select('empresa_id, nome')
      .eq('id', user.id)
      .single()

    if (!usuario?.empresa_id) {
      return Response.json({ error: 'Usuario nao vinculado a empresa' }, { status: 400 })
    }

    const body = (await request.json()) as ChatRequest
    if (!body.mensagem?.trim()) {
      return Response.json({ error: 'Mensagem obrigatoria' }, { status: 400 })
    }

    const apiKey = process.env.GOOGLE_API_KEY
    if (!apiKey || apiKey === 'SUA_CHAVE_AQUI') {
      return Response.json({ error: 'GOOGLE_API_KEY nao configurada. Adicione no .env.local' }, { status: 500 })
    }

    // Buscar ou criar conversa
    let conversaId = body.conversa_id
    if (!conversaId) {
      const { data: conversa, error: convErr } = await supabase
        .from('chat_conversas')
        .insert({
          usuario_id: user.id,
          empresa_id: usuario.empresa_id,
          titulo: body.mensagem.slice(0, 80),
        })
        .select('id')
        .single()

      if (convErr || !conversa) {
        console.error('Erro ao criar conversa:', convErr)
        return Response.json({ error: 'Erro ao criar conversa' }, { status: 500 })
      }
      conversaId = conversa.id
    }

    // Salvar mensagem do usuario
    const { error: userMsgErr } = await supabase.from('chat_mensagens').insert({
      conversa_id: conversaId,
      role: 'user',
      conteudo: body.mensagem,
    })
    if (userMsgErr) {
      console.error('Erro ao salvar mensagem do usuario:', userMsgErr)
      return Response.json({ error: 'Erro ao salvar mensagem' }, { status: 500 })
    }

    // Buscar contexto real do banco
    const contexto = await buscarContexto(supabase, usuario.empresa_id, body.cte_id)

    // Buscar historico da conversa (ultimas 10 mensagens)
    const { data: historico } = await supabase
      .from('chat_mensagens')
      .select('role, conteudo')
      .eq('conversa_id', conversaId)
      .order('created_at', { ascending: true })
      .limit(10)

    // Montar prompt com contexto
    const contextoParts = [
      `\n--- DADOS REAIS DA EMPRESA ---`,
      `Empresa: ${contexto.empresa ? (contexto.empresa as any).razao_social : 'N/A'}`,
      `CNPJ: ${contexto.empresa ? (contexto.empresa as any).cnpj : 'N/A'}`,
      `UF: ${contexto.empresa ? (contexto.empresa as any).uf : 'N/A'}`,
      `\nMETRICAS:`,
      `- Total CT-es: ${(contexto.metricas as any).total_ctes}`,
      `- Autorizados: ${(contexto.metricas as any).autorizados}`,
      `- Com erro: ${(contexto.metricas as any).erros}`,
      `- Rejeitados: ${(contexto.metricas as any).rejeitados}`,
      `- Pendentes: ${(contexto.metricas as any).pendentes}`,
    ]

    if (Array.isArray(contexto.ultimos_ctes) && contexto.ultimos_ctes.length > 0) {
      contextoParts.push(`\nULTIMOS CT-es:`)
      for (const cte of contexto.ultimos_ctes as any[]) {
        let linha = `- #${cte.numero_cte || 'S/N'} | ${cte.status} | R$${cte.valor_total || 0} | ${cte.destinatario_nome || 'N/A'} (${cte.uf_destino || '?'})`
        if (cte.codigo_retorno) linha += ` | Codigo retorno: ${cte.codigo_retorno}`
        if (cte.mensagem_retorno) linha += ` | Mensagem: ${cte.mensagem_retorno}`
        if (!cte.codigo_retorno && cte.erro_mensagem) linha += ` | Erro: ${cte.erro_mensagem}`
        contextoParts.push(linha)
      }
    }

    if (contexto.cte_consultado) {
      const c = contexto.cte_consultado as any
      contextoParts.push(`\nCT-e CONSULTADO (detalhe):`)
      contextoParts.push(`Numero: ${c.numero_cte}, Status: ${c.status}, Valor: R$${c.valor_total}`)
      contextoParts.push(`Origem: ${c.municipio_origem}/${c.uf_origem} -> Destino: ${c.municipio_destino}/${c.uf_destino}`)
      contextoParts.push(`CFOP: ${c.cfop}, Codigo retorno: ${c.codigo_retorno || 'N/A'}, Mensagem retorno: ${c.mensagem_retorno || 'N/A'}, Erro: ${c.erro_mensagem || 'nenhum'}`)
      if (c.xml_conteudo) {
        contextoParts.push(`XML disponivel: sim (${c.xml_conteudo.length} chars)`)
      }
    }

    const contextoTexto = contextoParts.join('\n')

    // Chamar Gemini
    const genAI = new GoogleGenerativeAI(apiKey)
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' })

    const chatHistory = (historico || [])
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .slice(0, -1) // remover a mensagem atual que acabamos de inserir
      .map(m => ({
        role: m.role === 'assistant' ? 'model' as const : 'user' as const,
        parts: [{ text: m.conteudo }],
      }))

    const chat = model.startChat({
      history: [
        { role: 'user', parts: [{ text: 'Sistema: ' + SYSTEM_PROMPT + contextoTexto }] },
        { role: 'model', parts: [{ text: 'Entendido! Sou o assistente CT-e Inteligente. Tenho acesso aos dados da empresa e estou pronto para ajudar. Como posso ajudar?' }] },
        ...chatHistory,
      ],
    })

    const result = await chat.sendMessage(body.mensagem)
    const resposta = result.response.text()

    // Salvar resposta do assistente
    const { error: asstMsgErr } = await supabase.from('chat_mensagens').insert({
      conversa_id: conversaId,
      role: 'assistant',
      conteudo: resposta,
    })
    if (asstMsgErr) {
      console.error('Erro ao salvar resposta do assistente:', asstMsgErr)
    }

    // Atualizar titulo da conversa se for a primeira mensagem
    if (!body.conversa_id) {
      await supabase
        .from('chat_conversas')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', conversaId)
    }

    return Response.json({
      resposta,
      conversa_id: conversaId,
    })
  } catch (error: any) {
    console.error('Chat API error:', error)
    return Response.json(
      { error: error.message || 'Erro interno do servidor' },
      { status: 500 }
    )
  }
}
