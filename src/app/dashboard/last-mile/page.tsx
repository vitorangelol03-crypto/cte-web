'use client'

import { useEffect, useMemo, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useUser } from '@/hooks/use-user'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'
import {
  Check,
  X,
  Eye,
  Loader2,
  Rocket,
  Search,
  Package,
  CheckCircle2,
  XCircle,
  Clock,
  FileCheck2,
  Layers,
} from 'lucide-react'

type EntregaStatus = 'pendente' | 'aprovado' | 'rejeitado' | 'em_geracao' | 'cte_gerado'

interface Entrega {
  id: string
  tracking: string | null
  tomador_nome: string | null
  tomador_cnpj: string | null
  transportadora: string | null
  origem_cidade: string | null
  origem_uf: string | null
  destino_cidade: string | null
  destino_uf: string | null
  valor_final: number | null
  peso_real: number | null
  qtd_volumes: number | null
  data_prestacao: string | null
  periodo: string | null
  rota: string | null
  hub: string | null
  xpt: string | null
  placa: string | null
  motorista: string | null
  status: EntregaStatus
  motivo_rejeicao: string | null
  numero_cte: number | null
  chave_cte: string | null
  lote_id: string | null
  created_at: string
}

interface Resumo {
  empresa_id: string
  pendentes: number
  aprovadas: number
  em_geracao: number
  cte_gerado: number
  rejeitadas: number
  total: number
}

const PAGE_SIZE = 50

const STATUS_META: Record<EntregaStatus, { label: string; className: string }> = {
  pendente: { label: 'Pendente', className: 'bg-amber-500/10 text-amber-700 border-amber-200' },
  aprovado: { label: 'Aprovado', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-200' },
  rejeitado: { label: 'Rejeitado', className: 'bg-red-500/10 text-red-700 border-red-200' },
  em_geracao: { label: 'Em geração', className: 'bg-purple-500/10 text-purple-700 border-purple-200' },
  cte_gerado: { label: 'CT-e gerado', className: 'bg-emerald-700/10 text-emerald-800 border-emerald-300' },
}

function formatBRL(v: number | null | undefined) {
  if (v === null || v === undefined) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

export default function LastMilePage() {
  const { profile } = useUser()
  const supabase = useMemo(() => createClient(), [])
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  const [resumo, setResumo] = useState<Resumo>({
    empresa_id: '',
    pendentes: 0,
    aprovadas: 0,
    em_geracao: 0,
    cte_gerado: 0,
    rejeitadas: 0,
    total: 0,
  })
  const [entregas, setEntregas] = useState<Entrega[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [total, setTotal] = useState(0)
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')
  const [filtroPeriodo, setFiltroPeriodo] = useState<string>('todos')
  const [filtroTracking, setFiltroTracking] = useState<string>('')
  const [periodosDisponiveis, setPeriodosDisponiveis] = useState<string[]>([])
  const [loteAtivo, setLoteAtivo] = useState<string | null>(null)
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set())
  const [rejeitarOpen, setRejeitarOpen] = useState(false)
  const [rejeitarIds, setRejeitarIds] = useState<string[]>([])
  const [motivoRejeicao, setMotivoRejeicao] = useState('')
  const [detalhesOpen, setDetalhesOpen] = useState(false)
  const [detalhesEntrega, setDetalhesEntrega] = useState<Entrega | null>(null)
  const [gerando, setGerando] = useState(false)
  const [agindo, setAgindo] = useState(false)

  // Descobre empresa do usuário
  useEffect(() => {
    if (!profile) return
    supabase
      .from('usuarios')
      .select('empresa_id')
      .eq('id', profile.id)
      .single()
      .then(({ data }) => {
        if (data?.empresa_id) setEmpresaId(data.empresa_id)
      })
  }, [profile, supabase])

  // Seleciona automaticamente o último lote Last Mile
  useEffect(() => {
    if (!empresaId) return
    supabase
      .from('lotes')
      .select('id, ia_analise, created_at')
      .eq('empresa_id', empresaId)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => {
        const ultimo = (data || []).find(l => (l.ia_analise as { tipo?: string } | null)?.tipo === 'last_mile')
        if (ultimo) setLoteAtivo(ultimo.id)
      })
  }, [empresaId, supabase])

  const carregarResumo = useCallback(async () => {
    if (!empresaId) return
    // vw_entregas_resumo retorna 1 linha por (empresa_id, periodo) — agregamos no client
    const { data } = await supabase
      .from('vw_entregas_resumo')
      .select('*')
      .eq('empresa_id', empresaId)
    if (!data || data.length === 0) {
      setResumo({ empresa_id: empresaId, pendentes: 0, aprovadas: 0, em_geracao: 0, cte_gerado: 0, rejeitadas: 0, total: 0 })
      return
    }
    type Agg = { pendentes: number; aprovadas: number; em_geracao: number; cte_gerado: number; rejeitadas: number; total: number }
    const agg = (data as Array<Record<string, unknown>>).reduce<Agg>((acc, row) => {
      const num = (k: string) => Number(row[k] ?? 0) || 0
      acc.pendentes += num('pendentes')
      acc.aprovadas += num('aprovadas')
      acc.em_geracao += num('em_geracao')
      acc.cte_gerado += num('cte_gerados') || num('cte_gerado')
      acc.rejeitadas += num('rejeitadas')
      acc.total += num('total')
      return acc
    }, { pendentes: 0, aprovadas: 0, em_geracao: 0, cte_gerado: 0, rejeitadas: 0, total: 0 })
    setResumo({ empresa_id: empresaId, ...agg })
  }, [empresaId, supabase])

  const carregarEntregas = useCallback(async () => {
    if (!empresaId) return
    setLoading(true)
    // count='estimated' evita statement_timeout em tabelas grandes (>100k rows).
    // count='exact' faz scan full sob a query e estoura para empresas com >100k entregas.
    let q = supabase
      .from('entregas')
      .select('*', { count: 'estimated' })
      .eq('empresa_id', empresaId)
      .order('created_at', { ascending: false })

    if (filtroStatus !== 'todos') q = q.eq('status', filtroStatus)
    if (filtroPeriodo !== 'todos') q = q.eq('periodo', filtroPeriodo)
    if (filtroTracking.trim()) q = q.ilike('tracking', `%${filtroTracking.trim()}%`)

    const from = page * PAGE_SIZE
    const to = from + PAGE_SIZE - 1
    const { data, count, error } = await q.range(from, to)
    if (error) {
      console.error('[last-mile] carregarEntregas erro:', error)
    }
    setEntregas((data as Entrega[]) || [])
    setTotal(count || 0)
    setLoading(false)
  }, [empresaId, filtroStatus, filtroPeriodo, filtroTracking, page, supabase])

  const carregarPeriodos = useCallback(async () => {
    if (!empresaId) return
    const { data } = await supabase
      .from('entregas')
      .select('periodo')
      .eq('empresa_id', empresaId)
      .not('periodo', 'is', null)
      .limit(500)
    const unicos = Array.from(new Set((data || []).map(r => r.periodo).filter(Boolean))) as string[]
    setPeriodosDisponiveis(unicos.sort().reverse())
  }, [empresaId, supabase])

  useEffect(() => {
    if (empresaId) {
      carregarResumo()
      carregarPeriodos()
    }
  }, [empresaId, carregarResumo, carregarPeriodos])

  useEffect(() => {
    carregarEntregas()
  }, [carregarEntregas])

  // Realtime: vw_entregas_resumo é view; assinamos entregas para re-fetch cards
  useEffect(() => {
    if (!empresaId) return
    const channel = supabase
      .channel(`last-mile-${empresaId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'entregas', filter: `empresa_id=eq.${empresaId}` },
        () => {
          carregarResumo()
        },
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [empresaId, carregarResumo, supabase])

  function toggleSelecionada(id: string) {
    setSelecionadas(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelecionarTodas() {
    if (selecionadas.size === entregas.length) {
      setSelecionadas(new Set())
    } else {
      setSelecionadas(new Set(entregas.map(e => e.id)))
    }
  }

  async function aprovar(ids: string[]) {
    if (!ids.length) return
    setAgindo(true)
    try {
      const res = await fetch('/api/entregas/aprovar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entrega_ids: ids }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast.success(`${ids.length} entrega(s) aprovada(s)`)
      setSelecionadas(new Set())
      await Promise.all([carregarEntregas(), carregarResumo()])
    } catch (e) {
      toast.error('Erro ao aprovar', { description: e instanceof Error ? e.message : '' })
    } finally {
      setAgindo(false)
    }
  }

  async function aprovarTodasPendentes() {
    if (!loteAtivo) {
      toast.error('Selecione um lote primeiro')
      return
    }
    setAgindo(true)
    try {
      const res = await fetch('/api/entregas/aprovar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lote_id: loteAtivo, aprovar_todas_pendentes: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast.success('Todas as pendentes foram aprovadas')
      setSelecionadas(new Set())
      await Promise.all([carregarEntregas(), carregarResumo()])
    } catch (e) {
      toast.error('Erro', { description: e instanceof Error ? e.message : '' })
    } finally {
      setAgindo(false)
    }
  }

  function abrirRejeicao(ids: string[]) {
    setRejeitarIds(ids)
    setMotivoRejeicao('')
    setRejeitarOpen(true)
  }

  async function confirmarRejeicao() {
    if (motivoRejeicao.trim().length < 3) {
      toast.error('Informe o motivo')
      return
    }
    setAgindo(true)
    try {
      const res = await fetch('/api/entregas/rejeitar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entrega_ids: rejeitarIds, motivo: motivoRejeicao.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast.success(`${rejeitarIds.length} entrega(s) rejeitada(s)`)
      setRejeitarOpen(false)
      setSelecionadas(new Set())
      await Promise.all([carregarEntregas(), carregarResumo()])
    } catch (e) {
      toast.error('Erro ao rejeitar', { description: e instanceof Error ? e.message : '' })
    } finally {
      setAgindo(false)
    }
  }

  async function gerarCtes() {
    if (!loteAtivo) {
      toast.error('Nenhum lote ativo')
      return
    }
    setGerando(true)
    try {
      const res = await fetch('/api/entregas/gerar-ctes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lote_id: loteAtivo }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro')
      toast.success(`Geração iniciada para ${data.total} CT-e(s)`, {
        description: 'As entregas migraram para "em geração". Acompanhe pelos cards.',
      })
      await Promise.all([carregarEntregas(), carregarResumo()])
    } catch (e) {
      toast.error('Erro ao gerar CT-es', { description: e instanceof Error ? e.message : '' })
    } finally {
      setGerando(false)
    }
  }

  const totalPaginas = Math.ceil(total / PAGE_SIZE) || 1
  const aprovadasNoLote = loteAtivo
    ? entregas.filter(e => e.status === 'aprovado' && e.lote_id === loteAtivo).length
    : 0

  return (
    <div className="space-y-6">
      {/* Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard icon={Clock} label="Pendentes" value={resumo.pendentes} tone="amber" />
        <StatCard icon={CheckCircle2} label="Aprovadas" value={resumo.aprovadas} tone="emerald" />
        <StatCard icon={Loader2} label="Em geração" value={resumo.em_geracao} tone="purple" />
        <StatCard icon={FileCheck2} label="CT-e gerado" value={resumo.cte_gerado} tone="emerald-dark" />
        <StatCard icon={XCircle} label="Rejeitadas" value={resumo.rejeitadas} tone="red" />
        <StatCard icon={Layers} label="Total" value={resumo.total} tone="blue" />
      </div>

      {/* Filtros + Ação principal */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex-1 min-w-48">
              <label className="text-xs font-semibold uppercase text-muted-foreground">Tracking</label>
              <div className="relative mt-1">
                <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Buscar por tracking..."
                  className="pl-9"
                  value={filtroTracking}
                  onChange={e => { setFiltroTracking(e.target.value); setPage(0) }}
                />
              </div>
            </div>
            <div className="min-w-40">
              <label className="text-xs font-semibold uppercase text-muted-foreground">Status</label>
              <Select value={filtroStatus} onValueChange={(v: string | null) => { setFiltroStatus(v ?? 'todos'); setPage(0) }}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  <SelectItem value="pendente">Pendentes</SelectItem>
                  <SelectItem value="aprovado">Aprovadas</SelectItem>
                  <SelectItem value="em_geracao">Em geração</SelectItem>
                  <SelectItem value="cte_gerado">CT-e gerado</SelectItem>
                  <SelectItem value="rejeitado">Rejeitadas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-40">
              <label className="text-xs font-semibold uppercase text-muted-foreground">Período</label>
              <Select value={filtroPeriodo} onValueChange={(v: string | null) => { setFiltroPeriodo(v ?? 'todos'); setPage(0) }}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos</SelectItem>
                  {periodosDisponiveis.map(p => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {aprovadasNoLote > 0 && (
              <Button
                onClick={gerarCtes}
                disabled={gerando}
                size="lg"
                className="bg-gradient-to-r from-emerald-600 to-emerald-700 text-white hover:from-emerald-700 hover:to-emerald-800"
              >
                {gerando ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Gerando...</>
                ) : (
                  <><Rocket className="h-4 w-4 mr-2" /> Gerar CT-es das aprovadas ({aprovadasNoLote})</>
                )}
              </Button>
            )}
          </div>

          {/* Barra de ações em lote */}
          <div className="flex flex-wrap gap-2 items-center pt-2 border-t">
            <span className="text-xs text-muted-foreground">
              {selecionadas.size > 0 ? `${selecionadas.size} selecionada(s)` : 'Ações:'}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={selecionadas.size === 0 || agindo}
              onClick={() => aprovar(Array.from(selecionadas))}
              className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
            >
              <Check className="h-3.5 w-3.5 mr-1" /> Aprovar selecionadas
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={selecionadas.size === 0 || agindo}
              onClick={() => abrirRejeicao(Array.from(selecionadas))}
              className="text-red-700 border-red-300 hover:bg-red-50"
            >
              <X className="h-3.5 w-3.5 mr-1" /> Rejeitar selecionadas
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={agindo || !loteAtivo || resumo.pendentes === 0}
              onClick={aprovarTodasPendentes}
            >
              <Check className="h-3.5 w-3.5 mr-1" /> Aprovar todas pendentes
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tabela */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10 pl-6">
                  <input
                    type="checkbox"
                    checked={entregas.length > 0 && selecionadas.size === entregas.length}
                    onChange={toggleSelecionarTodas}
                    className="rounded"
                  />
                </TableHead>
                <TableHead>Tracking</TableHead>
                <TableHead>Rota</TableHead>
                <TableHead>Origem → Destino</TableHead>
                <TableHead>Motorista</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-6 text-center">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" />
                  </TableCell>
                </TableRow>
              ) : entregas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                    <Package className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    Nenhuma entrega encontrada.
                  </TableCell>
                </TableRow>
              ) : (
                entregas.map(e => (
                  <TableRow key={e.id} data-state={selecionadas.has(e.id) ? 'selected' : undefined}>
                    <TableCell className="pl-6">
                      <input
                        type="checkbox"
                        checked={selecionadas.has(e.id)}
                        onChange={() => toggleSelecionada(e.id)}
                        className="rounded"
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs">{e.tracking || '—'}</TableCell>
                    <TableCell className="text-sm">{e.rota || '—'}</TableCell>
                    <TableCell className="text-sm">
                      {(e.origem_cidade || '—')}/{e.origem_uf || '—'} → {(e.destino_cidade || '—')}/{e.destino_uf || '—'}
                    </TableCell>
                    <TableCell className="text-sm">{e.motorista || '—'}</TableCell>
                    <TableCell className="text-right font-mono text-sm">{formatBRL(e.valor_final)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={STATUS_META[e.status]?.className}>
                        {STATUS_META[e.status]?.label || e.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="pr-6">
                      <div className="flex justify-center gap-1">
                        {e.status === 'pendente' && (
                          <>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              onClick={() => aprovar([e.id])}
                              title="Aprovar"
                              className="text-emerald-600 hover:bg-emerald-50"
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              onClick={() => abrirRejeicao([e.id])}
                              title="Rejeitar"
                              className="text-red-600 hover:bg-red-50"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => { setDetalhesEntrega(e); setDetalhesOpen(true) }}
                          title="Detalhes"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          {totalPaginas > 1 && (
            <div className="flex items-center justify-between px-6 py-3 border-t text-sm">
              <span className="text-muted-foreground">
                Página {page + 1} de {totalPaginas} · {total} entregas
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
                  Anterior
                </Button>
                <Button size="sm" variant="outline" disabled={page + 1 >= totalPaginas} onClick={() => setPage(p => p + 1)}>
                  Próxima
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Rejeitar */}
      <Dialog open={rejeitarOpen} onOpenChange={setRejeitarOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejeitar {rejeitarIds.length} entrega(s)</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase text-muted-foreground">Motivo</label>
            <Textarea
              value={motivoRejeicao}
              onChange={e => setMotivoRejeicao(e.target.value)}
              placeholder="Informe o motivo da rejeição..."
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejeitarOpen(false)}>Cancelar</Button>
            <Button
              onClick={confirmarRejeicao}
              disabled={agindo || motivoRejeicao.trim().length < 3}
              className="bg-red-600 text-white hover:bg-red-700"
            >
              {agindo ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <X className="h-4 w-4 mr-2" />}
              Rejeitar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Detalhes */}
      <Dialog open={detalhesOpen} onOpenChange={setDetalhesOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detalhes da entrega</DialogTitle>
          </DialogHeader>
          {detalhesEntrega && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <DetailField label="Tracking" value={detalhesEntrega.tracking} />
              <DetailField label="Status" value={STATUS_META[detalhesEntrega.status]?.label} />
              <DetailField label="Tomador" value={detalhesEntrega.tomador_nome} />
              <DetailField label="CNPJ Tomador" value={detalhesEntrega.tomador_cnpj} />
              <DetailField label="Transportadora" value={detalhesEntrega.transportadora} />
              <DetailField label="Rota" value={detalhesEntrega.rota} />
              <DetailField label="Origem" value={`${detalhesEntrega.origem_cidade || '—'}/${detalhesEntrega.origem_uf || '—'}`} />
              <DetailField label="Destino" value={`${detalhesEntrega.destino_cidade || '—'}/${detalhesEntrega.destino_uf || '—'}`} />
              <DetailField label="Hub" value={detalhesEntrega.hub} />
              <DetailField label="XPT" value={detalhesEntrega.xpt} />
              <DetailField label="Placa" value={detalhesEntrega.placa} />
              <DetailField label="Motorista" value={detalhesEntrega.motorista} />
              <DetailField label="Valor final" value={formatBRL(detalhesEntrega.valor_final)} />
              <DetailField label="Peso (kg)" value={detalhesEntrega.peso_real?.toString()} />
              <DetailField label="Volumes" value={detalhesEntrega.qtd_volumes?.toString()} />
              <DetailField label="Período" value={detalhesEntrega.periodo} />
              <DetailField label="Data prestação" value={detalhesEntrega.data_prestacao} />
              {detalhesEntrega.numero_cte && <DetailField label="Número CT-e" value={detalhesEntrega.numero_cte.toString()} />}
              {detalhesEntrega.chave_cte && (
                <div className="col-span-2">
                  <DetailField label="Chave CT-e" value={detalhesEntrega.chave_cte} />
                </div>
              )}
              {detalhesEntrega.motivo_rejeicao && (
                <div className="col-span-2">
                  <DetailField label="Motivo rejeição" value={detalhesEntrega.motivo_rejeicao} />
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

type Tone = 'amber' | 'emerald' | 'emerald-dark' | 'red' | 'blue' | 'purple'

const TONE_MAP: Record<Tone, string> = {
  amber: 'from-amber-50 to-amber-100/50 text-amber-700 border-amber-200',
  emerald: 'from-emerald-50 to-emerald-100/50 text-emerald-700 border-emerald-200',
  'emerald-dark': 'from-emerald-100 to-emerald-200/50 text-emerald-800 border-emerald-300',
  red: 'from-red-50 to-red-100/50 text-red-700 border-red-200',
  blue: 'from-blue-50 to-blue-100/50 text-blue-700 border-blue-200',
  purple: 'from-purple-50 to-purple-100/50 text-purple-700 border-purple-200',
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: number
  tone: Tone
}) {
  return (
    <div className={`rounded-xl border bg-gradient-to-br p-4 ${TONE_MAP[tone]}`}>
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider opacity-80">{label}</p>
          <p className="text-3xl font-bold mt-1">{value.toLocaleString('pt-BR')}</p>
        </div>
        <Icon className="h-6 w-6 opacity-60" />
      </div>
    </div>
  )
}

function DetailField({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="text-sm font-medium">{value || '—'}</p>
    </div>
  )
}
