'use client'

import { useCallback, useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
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
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Loader2,
  CheckCircle2,
  X,
  FileText,
  Target,
  BadgeDollarSign,
} from 'lucide-react'
import { toast } from 'sonner'

interface Oportunidade {
  id: string
  tipo_oportunidade: string
  titulo: string
  descricao: string
  fundamento_legal: string | null
  situacao_atual: string | null
  imposto_atual: string | null
  valor_atual_mes: number | null
  valor_economia_mes: number | null
  valor_economia_ano: number | null
  percentual_economia: number | null
  confianca: number | null
  status: string
  dados_analise: Record<string, unknown>
  created_at: string
}

interface Historico {
  id: string
  mes_referencia: string
  tipo_economia: string | null
  valor_economizado: number | null
  total_documentos: number | null
}

interface VwEconomia {
  economia_potencial_mes: number | null
  economia_potencial_ano: number | null
  economia_realizada_total: number | null
  total_oportunidades: number | null
  pendentes: number | null
  aplicadas: number | null
}

function formatBRL(v: number | null | undefined) {
  if (v === null || v === undefined) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

const TIPO_LABEL: Record<string, { label: string; icon: string; cor: string }> = {
  diferimento_icms: { label: 'Diferimento ICMS', icon: '💰', cor: 'bg-emerald-500/10 text-emerald-700' },
  isencao_simples: { label: 'Isenção Simples', icon: '🏢', cor: 'bg-blue-500/10 text-blue-700' },
  reducao_base_calculo: { label: 'Redução Base Cálculo', icon: '📉', cor: 'bg-purple-500/10 text-purple-700' },
  cfop_incorreto: { label: 'CFOP Incorreto', icon: '⚠️', cor: 'bg-amber-500/10 text-amber-700' },
  difal_indevido: { label: 'DIFAL Indevido', icon: '🚫', cor: 'bg-red-500/10 text-red-700' },
  aliquota_iss_menor: { label: 'Alíquota ISS Menor', icon: '📋', cor: 'bg-cyan-500/10 text-cyan-700' },
  credito_icms: { label: 'Crédito ICMS', icon: '💳', cor: 'bg-indigo-500/10 text-indigo-700' },
}

export default function ConsultorFiscalPage() {
  const [loading, setLoading] = useState(true)
  const [analisando, setAnalisando] = useState(false)
  const [aplicandoId, setAplicandoId] = useState<string | null>(null)
  const [oportunidades, setOportunidades] = useState<Oportunidade[]>([])
  const [historico, setHistorico] = useState<Historico[]>([])
  const [resumo, setResumo] = useState<VwEconomia | null>(null)
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  const supabase = createClient()

  const carregar = useCallback(async () => {
    setLoading(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setLoading(false); return }
    const { data: usuario } = await supabase
      .from('usuarios')
      .select('empresa_id')
      .eq('id', user.id)
      .single()
    if (!usuario?.empresa_id) { setLoading(false); return }
    setEmpresaId(usuario.empresa_id)

    const { data: ops } = await supabase
      .from('oportunidades_fiscais')
      .select('*')
      .eq('empresa_id', usuario.empresa_id)
      .order('valor_economia_ano', { ascending: false, nullsFirst: false })
    setOportunidades((ops as Oportunidade[]) || [])

    const { data: hist } = await supabase
      .from('historico_economia_fiscal')
      .select('*')
      .eq('empresa_id', usuario.empresa_id)
      .order('mes_referencia', { ascending: false })
      .limit(12)
    setHistorico((hist as Historico[]) || [])

    const { data: vw } = await supabase
      .from('vw_economia_fiscal_empresa')
      .select('*')
      .eq('empresa_id', usuario.empresa_id)
      .maybeSingle()
    if (vw) setResumo(vw as VwEconomia)

    setLoading(false)
  }, [supabase])

  useEffect(() => { carregar() }, [carregar])

  async function analisar() {
    setAnalisando(true)
    try {
      const res = await fetch('/api/consultor-fiscal/analisar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Falha na análise')
      toast.success(`${data.oportunidades.length} oportunidade(s) encontrada(s)`, {
        description: `Potencial: ${formatBRL(data.resumo?.economia_ano)}/ano`,
      })
      await carregar()
    } catch (e) {
      toast.error('Erro', { description: e instanceof Error ? e.message : '' })
    } finally {
      setAnalisando(false)
    }
  }

  async function aplicar(id: string) {
    setAplicandoId(id)
    try {
      const res = await fetch(`/api/consultor-fiscal/aplicar/${id}`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Falha')
      toast.success('Oportunidade aplicada', {
        description: 'Configuração fiscal atualizada',
      })
      await carregar()
    } catch (e) {
      toast.error('Erro', { description: e instanceof Error ? e.message : '' })
    } finally {
      setAplicandoId(null)
    }
  }

  async function ignorar(id: string) {
    await supabase
      .from('oportunidades_fiscais')
      .update({ status: 'descartado', descartado_motivo: 'Descartada pelo usuário' })
      .eq('id', id)
    toast.info('Oportunidade descartada')
    await carregar()
  }

  const pendentes = oportunidades.filter(o => o.status === 'pendente')
  const economiaPotencialMes = pendentes.reduce((s, o) => s + (o.valor_economia_mes || 0), 0)
  const economiaPotencialAno = pendentes.reduce((s, o) => s + (o.valor_economia_ano || 0), 0)
  const impostoAtualMes = pendentes.reduce((s, o) => s + (o.valor_atual_mes || 0), 0)
  const economiaRealizada = resumo?.economia_realizada_total || 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 flex items-center justify-center">
            <BadgeDollarSign className="h-5 w-5 text-emerald-700" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Consultor Fiscal</h1>
            <p className="text-sm text-muted-foreground">
              IA identifica onde você está pagando imposto a mais e como economizar legalmente
            </p>
          </div>
        </div>
        <Button onClick={analisar} disabled={analisando} size="lg" className="shadow-sm">
          {analisando ? (
            <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Analisando operação...</>
          ) : (
            <><Sparkles className="h-4 w-4 mr-2" /> Analisar minha operação</>
          )}
        </Button>
      </div>

      {/* Seção 1: Cards de resumo */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border bg-card">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 mb-2">
              <TrendingDown className="h-4 w-4 text-muted-foreground" />
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Imposto atual / mês
              </p>
            </div>
            <p className="text-2xl font-bold">{formatBRL(impostoAtualMes)}</p>
            <p className="text-xs text-muted-foreground mt-1">nas oportunidades analisadas</p>
          </CardContent>
        </Card>
        <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50 to-white">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Potencial de economia / mês
              </p>
            </div>
            <p className="text-2xl font-bold text-emerald-700">{formatBRL(economiaPotencialMes)}</p>
            <p className="text-xs text-emerald-600 mt-1">
              {pendentes.length} oportunidade(s) pendente(s)
            </p>
          </CardContent>
        </Card>
        <Card className="border-emerald-300 bg-gradient-to-br from-emerald-500/10 to-emerald-600/5">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 mb-2">
              <Target className="h-4 w-4 text-emerald-700" />
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                Economia anual potencial
              </p>
            </div>
            <p className="text-3xl font-bold text-emerald-800">{formatBRL(economiaPotencialAno)}</p>
            <p className="text-xs text-emerald-700 mt-1">
              {economiaRealizada > 0
                ? `já realizado: ${formatBRL(economiaRealizada)}`
                : 'aplique as oportunidades para realizar'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Seção 2: Oportunidades */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Oportunidades encontradas</CardTitle>
            {oportunidades.length > 0 && (
              <Badge variant="outline" className="text-xs">
                {pendentes.length} pendente(s) / {oportunidades.length} total
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : oportunidades.length === 0 ? (
            <div className="text-center py-12">
              <BadgeDollarSign className="h-12 w-12 text-muted-foreground/20 mx-auto mb-4" />
              <p className="text-sm font-semibold text-muted-foreground">Nenhuma análise ainda</p>
              <p className="text-xs text-muted-foreground/60 mt-1">
                Clique em "Analisar minha operação" para a IA identificar economias
              </p>
            </div>
          ) : (
            oportunidades.map(op => {
              const meta = TIPO_LABEL[op.tipo_oportunidade] || { label: op.tipo_oportunidade, icon: '💡', cor: '' }
              const desc = op.descricao
              return (
                <div
                  key={op.id}
                  className={`rounded-xl border p-4 ${
                    op.status === 'aplicado' ? 'border-emerald-200 bg-emerald-50/30' :
                    op.status === 'descartado' ? 'border-muted bg-muted/30 opacity-60' :
                    'border-border'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="text-2xl">{meta.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-2">
                        <Badge className={meta.cor}>{meta.label}</Badge>
                        {op.confianca !== null && (
                          <Badge variant="outline" className="text-xs">
                            Confiança {Math.round((op.confianca || 0) * 100)}%
                          </Badge>
                        )}
                        {op.status === 'aplicado' && (
                          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Aplicado
                          </Badge>
                        )}
                        {op.status === 'descartado' && (
                          <Badge variant="outline" className="text-muted-foreground">Descartado</Badge>
                        )}
                      </div>
                      <h3 className="text-sm font-bold leading-snug">{op.titulo}</h3>
                      <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{desc}</p>
                      {op.fundamento_legal && (
                        <p className="text-[10px] text-muted-foreground/80 mt-2 italic">
                          📖 {op.fundamento_legal}
                        </p>
                      )}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4 pt-3 border-t">
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Hoje ({op.imposto_atual || '—'})
                          </p>
                          <p className="text-sm font-bold">{formatBRL(op.valor_atual_mes)}/mês</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                            Depois
                          </p>
                          <p className="text-sm font-bold text-emerald-700">
                            -{formatBRL(op.valor_economia_mes)}/mês
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                            Economia ano
                          </p>
                          <p className="text-sm font-bold text-emerald-800">
                            {formatBRL(op.valor_economia_ano)}
                          </p>
                        </div>
                      </div>
                      {op.status === 'pendente' && (
                        <div className="flex gap-2 mt-4">
                          <Button
                            onClick={() => aplicar(op.id)}
                            disabled={aplicandoId === op.id}
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-700"
                          >
                            {aplicandoId === op.id ? (
                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                            )}
                            Aplicar agora
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => ignorar(op.id)}
                            className="text-muted-foreground"
                          >
                            <X className="h-3.5 w-3.5 mr-1.5" />
                            Descartar
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      {/* Seção 3: Histórico */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Histórico de economia realizada
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {historico.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">
              Ainda não há economia registrada. Aplique oportunidades para começar a contabilizar.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Mês</TableHead>
                  <TableHead>Tipo de economia</TableHead>
                  <TableHead>Documentos</TableHead>
                  <TableHead className="text-right pr-6">Valor economizado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historico.map(h => (
                  <TableRow key={h.id}>
                    <TableCell className="pl-6 text-sm">
                      {new Date(h.mes_referencia).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
                    </TableCell>
                    <TableCell className="text-sm">
                      {TIPO_LABEL[h.tipo_economia || '']?.label || h.tipo_economia}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {h.total_documentos || 0}
                    </TableCell>
                    <TableCell className="pr-6 text-right font-bold text-emerald-700">
                      {formatBRL(h.valor_economizado)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
