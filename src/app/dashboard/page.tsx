'use client'

import React, { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useUser } from '@/hooks/use-user'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import Link from 'next/link'
import {
  CheckCircle2,
  XCircle,
  Clock,
  Layers,
  ArrowUpRight,
  FileText,
  Sparkles,
  X,
  Loader2,
  BadgeDollarSign,
  TrendingUp,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface Metricas {
  autorizados: number
  erros: number
  pendentes: number
  lotes: number
}

interface CTeRow {
  id: string
  numero_cte: string
  status: string
  codigo_retorno: string | null
  mensagem_retorno: string | null
  dados: {
    remetente_razao?: string
    destinatario_razao?: string
    valor_total?: number
    destino?: string
  } | null
  created_at: string
}

const statusConfig: Record<string, { label: string; className: string }> = {
  autorizado: { label: 'Autorizado', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-200 hover:bg-emerald-500/20' },
  pendente: { label: 'Pendente', className: 'bg-amber-500/10 text-amber-700 border-amber-200 hover:bg-amber-500/20' },
  enviado: { label: 'Enviado', className: 'bg-amber-500/10 text-amber-700 border-amber-200 hover:bg-amber-500/20' },
  rascunho: { label: 'Rascunho', className: 'bg-gray-500/10 text-gray-600 border-gray-200 hover:bg-gray-500/20' },
  erro_sefaz: { label: 'Erro SEFAZ', className: 'bg-red-500/10 text-red-700 border-red-200 hover:bg-red-500/20' },
  erro_validacao: { label: 'Erro Validacao', className: 'bg-red-500/10 text-red-700 border-red-200 hover:bg-red-500/20' },
  rejeicao: { label: 'Rejeitado', className: 'bg-red-500/10 text-red-700 border-red-200 hover:bg-red-500/20' },
  denegado: { label: 'Denegado', className: 'bg-red-500/10 text-red-700 border-red-200 hover:bg-red-500/20' },
  cancelado: { label: 'Cancelado', className: 'bg-gray-500/10 text-gray-600 border-gray-200 hover:bg-gray-500/20' },
  processando: { label: 'Processando', className: 'bg-blue-500/10 text-blue-700 border-blue-200 hover:bg-blue-500/20' },
}

export default function DashboardPage() {
  const [metricas, setMetricas] = useState<Metricas>({
    autorizados: 0,
    erros: 0,
    pendentes: 0,
    lotes: 0,
  })
  const [ctes, setCtes] = useState<CTeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [analiseCteId, setAnaliseCteId] = useState<string | null>(null)
  const [analiseResult, setAnaliseResult] = useState<string | null>(null)
  const [analiseLoading, setAnaliseLoading] = useState(false)
  const [economia, setEconomia] = useState<{
    potencial_mes: number
    potencial_ano: number
    pendentes: number
    realizada_total: number
  } | null>(null)
  const supabase = createClient()
  const { profile } = useUser()

  useEffect(() => {
    if (profile?.empresa_id) {
      fetchData()
    }
  }, [profile?.empresa_id])

  async function fetchData() {
    if (!profile?.empresa_id) return

    const inicioMes = new Date()
    inicioMes.setDate(1)
    inicioMes.setHours(0, 0, 0, 0)

    const empresaId = profile.empresa_id

    // NOTA: a tabela legada `ctes` foi substituída por `documentos` (filter tipo_doc='CTE').
    // count='estimated' evita statement_timeout em empresas com >100k CT-es.
    const [autorizados, erros, pendentes, lotes, ultimosCtes] = await Promise.all([
      supabase
        .from('documentos')
        .select('id', { count: 'estimated', head: true })
        .eq('empresa_id', empresaId)
        .eq('tipo_doc', 'CTE')
        .eq('status', 'autorizado')
        .gte('created_at', inicioMes.toISOString()),
      supabase
        .from('documentos')
        .select('id', { count: 'estimated', head: true })
        .eq('empresa_id', empresaId)
        .eq('tipo_doc', 'CTE')
        .in('status', ['erro_sefaz', 'erro_validacao', 'rejeicao', 'denegado']),
      supabase
        .from('documentos')
        .select('id', { count: 'estimated', head: true })
        .eq('empresa_id', empresaId)
        .eq('tipo_doc', 'CTE')
        .in('status', ['pendente', 'enviado', 'rascunho']),
      supabase
        .from('lotes')
        .select('id', { count: 'estimated', head: true })
        .eq('empresa_id', empresaId)
        .gte('created_at', inicioMes.toISOString()),
      supabase
        .from('documentos')
        .select('id, numero, status, codigo_retorno, mensagem_retorno, dados, created_at')
        .eq('empresa_id', empresaId)
        .eq('tipo_doc', 'CTE')
        .order('created_at', { ascending: false })
        .limit(8),
    ])

    setMetricas({
      autorizados: autorizados.count || 0,
      erros: erros.count || 0,
      pendentes: pendentes.count || 0,
      lotes: lotes.count || 0,
    })

    // adapter: documentos.numero (int) → numero_cte (string) que o resto do componente usa
    const ultimosAdapted = (ultimosCtes.data as Array<Record<string, unknown>> || []).map(d => ({
      ...d,
      numero_cte: String(d.numero ?? ''),
    })) as CTeRow[]
    setCtes(ultimosAdapted)

    const { data: vw } = await supabase
      .from('vw_economia_fiscal_empresa')
      .select('economia_potencial_mes, economia_potencial_ano, pendentes, economia_realizada_total')
      .eq('empresa_id', empresaId)
      .maybeSingle()
    if (vw) {
      setEconomia({
        potencial_mes: Number(vw.economia_potencial_mes || 0),
        potencial_ano: Number(vw.economia_potencial_ano || 0),
        pendentes: Number(vw.pendentes || 0),
        realizada_total: Number(vw.economia_realizada_total || 0),
      })
    }

    setLoading(false)
  }

  async function analisarCte(cte: CTeRow) {
    if (analiseCteId === cte.id && analiseResult) {
      setAnaliseCteId(null)
      setAnaliseResult(null)
      return
    }
    setAnaliseCteId(cte.id)
    setAnaliseResult(null)
    setAnaliseLoading(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensagem: `Analise o CT-e #${cte.numero_cte} e me diga em exatamente 3 linhas curtas e diretas:\nLinha 1 - ERRO: o que deu errado\nLinha 2 - CAUSA: por que aconteceu\nLinha 3 - SOLUCAO: como corrigir`,
          cte_id: cte.id,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setAnaliseResult(data.error || 'Erro ao analisar')
      } else {
        setAnaliseResult(data.resposta)
      }
    } catch {
      setAnaliseResult('Erro de conexao com o assistente IA')
    } finally {
      setAnaliseLoading(false)
    }
  }

  const cards = [
    {
      title: 'CT-es Autorizados',
      subtitle: 'Este mes',
      value: metricas.autorizados,
      icon: CheckCircle2,
      gradient: 'from-emerald-500 to-emerald-600',
      textColor: 'text-emerald-700',
      iconBg: 'bg-emerald-500/10',
    },
    {
      title: 'CT-es com Erro',
      subtitle: 'Total pendente',
      value: metricas.erros,
      icon: XCircle,
      gradient: 'from-red-500 to-red-600',
      textColor: 'text-red-700',
      iconBg: 'bg-red-500/10',
    },
    {
      title: 'Aguardando Envio',
      subtitle: 'Em fila',
      value: metricas.pendentes,
      icon: Clock,
      gradient: 'from-amber-500 to-amber-600',
      textColor: 'text-amber-700',
      iconBg: 'bg-amber-500/10',
    },
    {
      title: 'Lotes Processados',
      subtitle: 'Este mes',
      value: metricas.lotes,
      icon: Layers,
      gradient: 'from-blue-500 to-blue-600',
      textColor: 'text-blue-700',
      iconBg: 'bg-blue-500/10',
    },
  ]

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="pt-6">
                <div className="h-20 bg-muted rounded-lg" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card className="animate-pulse">
          <CardContent className="pt-6">
            <div className="h-64 bg-muted rounded-lg" />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Card
            key={card.title}
            className="group relative overflow-hidden border bg-card hover:shadow-lg transition-all duration-300"
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} opacity-[0.03] group-hover:opacity-[0.06] transition-opacity`} />
            <CardContent className="pt-6 relative">
              <div className="flex items-start justify-between">
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground font-medium">{card.title}</p>
                  <div className="flex items-baseline gap-2">
                    <p className="text-3xl font-bold tracking-tight">{card.value}</p>
                    <span className={`text-xs font-medium ${card.textColor} flex items-center gap-0.5`}>
                      {card.subtitle}
                    </span>
                  </div>
                </div>
                <div className={`h-12 w-12 rounded-xl ${card.iconBg} flex items-center justify-center`}>
                  <card.icon className={`h-6 w-6 ${card.textColor}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Economia Potencial */}
      {economia && economia.potencial_ano > 0 && (
        <Card className="border-emerald-300 bg-gradient-to-br from-emerald-500/10 via-emerald-50 to-white overflow-hidden relative">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
                  <BadgeDollarSign className="h-7 w-7 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                    💰 Economia potencial identificada
                  </p>
                  <p className="text-3xl font-bold text-emerald-800 mt-1">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(economia.potencial_ano)}
                    <span className="text-sm font-medium text-emerald-700 ml-2">/ano</span>
                  </p>
                  <p className="text-xs text-emerald-700 mt-1">
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(economia.potencial_mes)}/mês
                    {' · '}{economia.pendentes} oportunidade(s) pendente(s)
                  </p>
                </div>
              </div>
              <Link
                href="/dashboard/consultor-fiscal"
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors shadow-sm"
              >
                <TrendingUp className="h-4 w-4" />
                Ver detalhes
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent CT-es Table */}
      <Card className="border bg-card">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base">Ultimos CT-es</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Documentos emitidos recentemente</p>
              </div>
            </div>
            <a
              href="/dashboard/ctes"
              className="text-xs text-primary font-medium hover:underline flex items-center gap-1"
            >
              Ver todos <ArrowUpRight className="h-3 w-3" />
            </a>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-b">
                <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 h-10 pl-6">Numero</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 h-10">Destino</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 h-10">Remetente</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 h-10 text-right">Valor</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 h-10 text-center">Status</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 h-10 text-right">Data</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70 h-10 pr-6 text-center w-16">IA</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ctes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12">
                    <div className="flex flex-col items-center text-muted-foreground">
                      <FileText className="h-10 w-10 mb-3 opacity-20" />
                      <p className="font-medium">Nenhum CT-e emitido</p>
                      <p className="text-xs mt-1">Processe um lote de arquivos para comecar</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                ctes.map((cte) => {
                  const config = statusConfig[cte.status] || statusConfig.pendente
                  return (
                    <React.Fragment key={cte.id}>
                    <TableRow className="group cursor-pointer hover:bg-muted/50">
                      <TableCell className="pl-6 font-mono text-sm font-semibold">
                        #{cte.numero_cte.padStart(6, '0')}
                      </TableCell>
                      <TableCell className="text-sm">
                        {cte.dados?.destino || '—'}
                      </TableCell>
                      <TableCell className="text-sm truncate max-w-[200px]">
                        {cte.dados?.remetente_razao || '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono text-sm font-medium">
                        {cte.dados?.valor_total
                          ? new Intl.NumberFormat('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            }).format(cte.dados.valor_total)
                          : '—'}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className={`text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 ${config.className}`}>
                          {config.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-sm text-muted-foreground">
                        {format(new Date(cte.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="pr-6 text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className={`h-7 w-7 rounded-md ${analiseCteId === cte.id ? 'bg-violet-100 text-violet-700' : 'text-violet-600 hover:text-violet-700 hover:bg-violet-50'}`}
                          title="Analise IA"
                          onClick={() => analisarCte(cte)}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                    {analiseCteId === cte.id && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell colSpan={7} className="p-0 border-0">
                          <div className="mx-6 mb-3 rounded-xl bg-violet-50 dark:bg-violet-950/20 border border-violet-200 dark:border-violet-800 px-4 py-3 relative">
                            <button
                              onClick={() => { setAnaliseCteId(null); setAnaliseResult(null) }}
                              className="absolute top-2 right-2 h-5 w-5 rounded-full bg-violet-200 dark:bg-violet-800 flex items-center justify-center hover:bg-violet-300 dark:hover:bg-violet-700 transition-colors"
                            >
                              <X className="h-3 w-3 text-violet-700 dark:text-violet-300" />
                            </button>
                            {analiseLoading ? (
                              <div className="flex items-center gap-2 text-sm text-violet-700 dark:text-violet-300">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                {`Analisando CT-e #${cte.numero_cte.padStart(6, '0')}...`}
                              </div>
                            ) : analiseResult ? (
                              <div className="text-sm text-violet-900 dark:text-violet-100 whitespace-pre-line leading-relaxed pr-6">
                                {analiseResult}
                              </div>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                    </React.Fragment>
                  )
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
