'use client'

import React, { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useUser } from '@/hooks/use-user'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  FileText,
  Search,
  Code2,
  Ban,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Filter,
  Download,
  FileDown,
  Archive,
  FileSpreadsheet,
  Sparkles,
  X,
  Loader2,
} from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { toast } from 'sonner'
import JSZip from 'jszip'
import * as XLSX from 'xlsx'

interface CTeRow {
  id: string
  numero_cte: string
  chave_acesso: string | null
  status: string
  xml_gerado: string | null
  protocolo: string | null
  codigo_retorno: string | null
  mensagem_retorno: string | null
  ultimo_erro: string | null
  dados: {
    remetente_cnpj?: string
    remetente_razao?: string
    destinatario_cnpj?: string
    destinatario_razao?: string
    valor_total?: number
    destino?: string
    tracking?: string
  } | null
  created_at: string
}

const statusConfig: Record<string, { label: string; className: string }> = {
  autorizado: { label: 'Autorizado', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-200' },
  pendente: { label: 'Pendente', className: 'bg-amber-500/10 text-amber-700 border-amber-200' },
  enviado: { label: 'Enviado', className: 'bg-amber-500/10 text-amber-700 border-amber-200' },
  rascunho: { label: 'Rascunho', className: 'bg-gray-500/10 text-gray-600 border-gray-200' },
  erro_sefaz: { label: 'Erro SEFAZ', className: 'bg-red-500/10 text-red-700 border-red-200' },
  erro_validacao: { label: 'Erro Validacao', className: 'bg-red-500/10 text-red-700 border-red-200' },
  rejeicao: { label: 'Rejeitado', className: 'bg-red-500/10 text-red-700 border-red-200' },
  denegado: { label: 'Denegado', className: 'bg-red-500/10 text-red-700 border-red-200' },
  cancelado: { label: 'Cancelado', className: 'bg-gray-500/10 text-gray-600 border-gray-200' },
  processando: { label: 'Processando', className: 'bg-blue-500/10 text-blue-700 border-blue-200' },
}

const ERROR_STATUSES = ['erro_sefaz', 'erro_validacao', 'rejeicao', 'denegado']

const PAGE_SIZE = 20

export default function CTesPage() {
  const [ctes, setCtes] = useState<CTeRow[]>([])
  const [loading, setLoading] = useState(true)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [filtroStatus, setFiltroStatus] = useState('todos')
  const [busca, setBusca] = useState('')
  const [dataInicio, setDataInicio] = useState('')
  const [dataFim, setDataFim] = useState('')
  const [xmlModal, setXmlModal] = useState<string | null>(null)
  const [analiseCteId, setAnaliseCteId] = useState<string | null>(null)
  const [analiseResult, setAnaliseResult] = useState<string | null>(null)
  const [analiseLoading, setAnaliseLoading] = useState(false)
  const [cancelModal, setCancelModal] = useState<CTeRow | null>(null)
  const [cancelJustificativa, setCancelJustificativa] = useState('')
  const [cancelLoading, setCancelLoading] = useState(false)
  const [consultaLoading, setConsultaLoading] = useState<string | null>(null)
  const supabase = createClient()
  const { profile } = useUser()

  useEffect(() => {
    if (profile?.empresa_id) {
      fetchCtes()
    }
  }, [page, filtroStatus, dataInicio, dataFim, profile?.empresa_id])

  async function fetchCtes() {
    if (!profile?.empresa_id) return
    setLoading(true)

    // tabela legada `ctes` migrada para `documentos` (filter tipo_doc='CTE').
    // count='estimated' evita statement_timeout em volume alto.
    let query = supabase
      .from('documentos')
      .select('*', { count: 'estimated' })
      .eq('empresa_id', profile.empresa_id)
      .eq('tipo_doc', 'CTE')
      .order('created_at', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1)

    if (filtroStatus === 'erro') {
      query = query.in('status', ERROR_STATUSES)
    } else if (filtroStatus !== 'todos') {
      query = query.eq('status', filtroStatus)
    }

    if (dataInicio) {
      query = query.gte('created_at', new Date(dataInicio).toISOString())
    }

    if (dataFim) {
      const fim = new Date(dataFim)
      fim.setHours(23, 59, 59, 999)
      query = query.lte('created_at', fim.toISOString())
    }

    if (busca.trim()) {
      // documentos.numero é int — usa filtro distinto. ::text não suportado pelo PostgREST aqui.
      query = query.or(
        `chave_acesso.ilike.%${busca}%,mensagem_retorno.ilike.%${busca}%`
      )
    }

    const { data, count, error } = await query
    if (error) console.error('[ctes] fetch erro:', error)

    // adapter: documentos.numero → numero_cte (string) para o componente
    const adapted = (data as Array<Record<string, unknown>> || []).map(d => ({
      ...d,
      numero_cte: String(d.numero ?? ''),
    })) as CTeRow[]
    setCtes(adapted)
    setTotal(count || 0)
    setLoading(false)
  }

  function handleSearch() {
    setPage(0)
    fetchCtes()
  }

  async function handleCancelar() {
    if (!cancelModal) return
    if (cancelJustificativa.trim().length < 15) {
      toast.error('Justificativa deve ter no mínimo 15 caracteres')
      return
    }

    setCancelLoading(true)
    try {
      const res = await fetch('/api/ctes/cancelar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cte_id: cancelModal.id,
          justificativa: cancelJustificativa.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Erro ao cancelar CT-e')
      } else if (data.sucesso) {
        toast.success('CT-e cancelado com sucesso', { description: `Protocolo: ${data.protocolo || 'N/A'}` })
        setCancelModal(null)
        setCancelJustificativa('')
        fetchCtes()
      } else {
        toast.error(`Cancelamento rejeitado: ${data.mensagem}`, { description: `Código: ${data.codigo}` })
      }
    } catch {
      toast.error('Erro de conexão ao cancelar CT-e')
    } finally {
      setCancelLoading(false)
    }
  }

  async function handleConsultarStatus(cte: CTeRow) {
    setConsultaLoading(cte.id)
    try {
      const res = await fetch('/api/ctes/consultar-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cte_id: cte.id }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || 'Erro ao consultar status')
      } else {
        const msg = data.status_atualizado
          ? `Status atualizado para: ${data.status_atualizado}`
          : `Status atual: ${data.mensagem}`
        toast.success(msg, { description: `Código SEFAZ: ${data.codigo}` })
        if (data.status_atualizado) fetchCtes()
      }
    } catch {
      toast.error('Erro de conexão ao consultar status')
    } finally {
      setConsultaLoading(null)
    }
  }

  async function handleReprocessar(cte: CTeRow) {
    toast.info('Reprocessando CT-e...', { description: `#${cte.numero_cte.padStart(6, '0')}` })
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

  const totalPages = Math.ceil(total / PAGE_SIZE)

  function formatXml(xml: string) {
    try {
      let formatted = ''
      let indent = 0
      xml.split(/>\s*</).forEach((node) => {
        if (node.match(/^\/\w/)) indent--
        formatted += '  '.repeat(Math.max(indent, 0)) + '<' + node + '>\n'
        if (!node.match(/^\//) && !node.match(/\/$/)) indent++
      })
      return formatted.substring(1, formatted.length - 2)
    } catch {
      return xml
    }
  }

  function getOrigemDestino(cte: CTeRow): string {
    const destino = cte.dados?.destino
    if (destino) return destino
    return '—'
  }

  function downloadXml(cte: CTeRow) {
    if (!cte.xml_gerado) return
    const blob = new Blob([cte.xml_gerado], { type: 'application/xml' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `CTe_${cte.numero_cte.padStart(6, '0')}${cte.chave_acesso ? '_' + cte.chave_acesso : ''}.xml`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  async function downloadDacte(cte: CTeRow) {
    toast.info('Gerando DACTE...', { description: `CT-e #${cte.numero_cte.padStart(6, '0')}` })
    try {
      const res = await fetch(`/api/ctes/dacte?cte_id=${cte.id}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Erro ao gerar DACTE' }))
        toast.error(err.error || 'Erro ao gerar DACTE')
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `DACTE_${cte.numero_cte.padStart(6, '0')}.pdf`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Erro de conexão ao gerar DACTE')
    }
  }

  async function downloadAllXmlsZip() {
    const ctesComXml = ctes.filter((c) => c.xml_gerado)
    if (ctesComXml.length === 0) {
      toast.error('Nenhum CT-e com XML para baixar')
      return
    }

    toast.info('Gerando arquivo ZIP...', { description: `${ctesComXml.length} XMLs` })

    const zip = new JSZip()
    for (const cte of ctesComXml) {
      const filename = `CTe_${cte.numero_cte.padStart(6, '0')}${cte.chave_acesso ? '_' + cte.chave_acesso : ''}.xml`
      zip.file(filename, cte.xml_gerado!)
    }

    const blob = await zip.generateAsync({ type: 'blob' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `CTes_${format(new Date(), 'yyyy-MM-dd')}.zip`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)

    toast.success('ZIP gerado com sucesso!')
  }

  function exportarShopee() {
    if (ctes.length === 0) {
      toast.error('Nenhum CT-e para exportar')
      return
    }

    const COLUNAS_SHOPEE = [
      'Tipo do Serviço', 'Operação', 'XPT', 'Hub', 'Rota',
      'Período (Ano_Mês_Quinzena)',
      '3PL Tracking Number / Número Etiqueta / Ordem (Shopee)',
      '3PL Tracking Number (Enviado por API pela Transportadora)',
      'Data da Prestação do Serviço', 'Nome Tomador do Serviço',
      'CNPJ Tomador', 'Nome Transportadora (3PL)', 'CNPJ Emitente (3PL)',
      'CEP Origem', 'Cidade Origem', 'UF Origem',
      'CEP Entrega', 'Cidade Entrega', 'UF Entrega',
      'Dados do Seller', 'Data da Entrega', 'Quantidade Volume',
      'Peso Real', 'Peso Cubado', 'Peso Calculado/Cobrado',
      'Km Rodado', 'Tipo do Veículo',
      'Fator Agrupador (p/ Cobrança por Veiculo)', 'Placa',
      'Valor nota Fiscal Mercadoria', 'Tarifa Aplicada',
      'Frete/Tarifa Base (Peso/KM/Veículo)', 'Frete Calculado',
      'ADV', 'GRIS', 'Aliquota ICMS/ISS', 'Base Calc ICMS/ISS',
      'Valor ICMS/ISS', 'ICMS Subst', 'Outros Valores', 'Descontos',
      'Valor Final à Receber', 'Data Emissão Cte/NF', 'Fatura',
      'Número Cte', 'Número NF', 'Serie Cte/ Nf',
      'Chave de Acesso Cte', 'Motivo Rejeição CTE',
      'Prefeitura NFSe', 'Comentários', 'Payment Orders', 'Driver Name',
    ]

    const rows = ctes.map((cte) => {
      const tracking = (cte.dados?.tracking || '').replace('Tracking: ', '')
      const destino = cte.dados?.destino || ''
      const [cidadeEntrega, ufEntrega] = destino.includes('/')
        ? destino.split('/')
        : [destino, '']

      const row: Record<string, string> = {}
      COLUNAS_SHOPEE.forEach((col) => { row[col] = '' })

      row['3PL Tracking Number / Número Etiqueta / Ordem (Shopee)'] = tracking
      row['Nome Tomador do Serviço'] = cte.dados?.remetente_razao || ''
      row['CNPJ Tomador'] = cte.dados?.remetente_cnpj || ''
      row['Cidade Entrega'] = cidadeEntrega.trim()
      row['UF Entrega'] = ufEntrega.trim()
      row['Valor Final à Receber'] = cte.dados?.valor_total?.toString() || ''
      row['Data Emissão Cte/NF'] = format(new Date(cte.created_at), 'dd/MM/yyyy')
      row['Número Cte'] = cte.numero_cte
      row['Serie Cte/ Nf'] = '1'
      row['Chave de Acesso Cte'] = cte.chave_acesso || ''
      row['Motivo Rejeição CTE'] = cte.status === 'rejeicao' ? (cte.mensagem_retorno || '') : ''

      return row
    })

    const ws = XLSX.utils.json_to_sheet(rows, { header: COLUNAS_SHOPEE })
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Retorno')
    XLSX.writeFile(wb, `Retorno_Shopee_${format(new Date(), 'yyyy-MM-dd')}.xlsx`)

    toast.success('Planilha exportada!', { description: `${ctes.length} CT-es` })
  }

  return (
    <div className="space-y-6">
      {/* Filters */}
      <Card className="border bg-card">
        <CardContent className="pt-6">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por numero, chave de acesso..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                className="pl-9 h-10 bg-muted/30"
              />
            </div>
            <Select value={filtroStatus} onValueChange={(v) => { if (v) { setFiltroStatus(v); setPage(0) } }}>
              <SelectTrigger className="w-full lg:w-44 h-10">
                <Filter className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os status</SelectItem>
                <SelectItem value="autorizado">Autorizado</SelectItem>
                <SelectItem value="pendente">Pendente</SelectItem>
                <SelectItem value="erro">Com Erro</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
                <SelectItem value="rascunho">Rascunho</SelectItem>
              </SelectContent>
            </Select>
            <Input
              type="date"
              value={dataInicio}
              onChange={(e) => { setDataInicio(e.target.value); setPage(0) }}
              className="w-full lg:w-40 h-10"
              placeholder="Data inicio"
            />
            <Input
              type="date"
              value={dataFim}
              onChange={(e) => { setDataFim(e.target.value); setPage(0) }}
              className="w-full lg:w-40 h-10"
              placeholder="Data fim"
            />
            <Button onClick={handleSearch} className="h-10">
              <Search className="h-4 w-4 mr-2" />
              Buscar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card className="border bg-card">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base">Conhecimentos de Transporte</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {total} CT-e{total !== 1 ? 's' : ''} encontrado{total !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {ctes.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={exportarShopee}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Exportar para Shopee (.xlsx)
                </Button>
              )}
              {ctes.some((c) => c.xml_gerado) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={downloadAllXmlsZip}
                >
                  <Archive className="h-3.5 w-3.5" />
                  Baixar todos XMLs (.zip)
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent border-b">
                <TableHead className="text-xs font-semibold uppercase tracking-wider h-10 pl-6">Numero</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider h-10">Origem / Destino</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider h-10">Remetente</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider h-10 text-right">Valor</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider h-10 text-center">Status</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider h-10 text-right">Data</TableHead>
                <TableHead className="text-xs font-semibold uppercase tracking-wider h-10 pr-6 text-center">Acoes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 7 }).map((_, j) => (
                      <TableCell key={j}>
                        <div className="h-4 bg-muted rounded animate-pulse" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : ctes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12">
                    <div className="flex flex-col items-center text-muted-foreground">
                      <FileText className="h-10 w-10 mb-3 opacity-20" />
                      <p className="font-medium">Nenhum CT-e encontrado</p>
                      <p className="text-xs mt-1">Ajuste os filtros ou processe um novo lote</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                ctes.map((cte) => {
                  const config = statusConfig[cte.status] || statusConfig.pendente
                  const isError = ERROR_STATUSES.includes(cte.status)
                  return (
                    <React.Fragment key={cte.id}>
                    <TableRow className="group hover:bg-muted/30">
                      <TableCell className="pl-6">
                        <div>
                          <p className="font-mono text-sm font-semibold">
                            #{cte.numero_cte.padStart(6, '0')}
                          </p>
                          <p className="font-mono text-[10px] text-muted-foreground">
                            {cte.chave_acesso
                              ? cte.chave_acesso.slice(0, 10) + '...' + cte.chave_acesso.slice(-6)
                              : '—'}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm font-medium">{getOrigemDestino(cte)}</p>
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="text-sm font-medium truncate max-w-[200px]">
                            {cte.dados?.remetente_razao || '—'}
                          </p>
                          <p className="text-[10px] text-muted-foreground font-mono">
                            {cte.dados?.remetente_cnpj || ''}
                          </p>
                        </div>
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
                        {cte.ultimo_erro && isError && (
                          <p className="text-[9px] text-red-500 mt-1 max-w-[140px] truncate" title={cte.ultimo_erro}>
                            {cte.ultimo_erro.slice(0, 40)}...
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-sm text-muted-foreground">
                        {format(new Date(cte.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="pr-6">
                        <div className="flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {cte.xml_gerado && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded-md"
                                title="Ver XML"
                                onClick={() => setXmlModal(cte.xml_gerado)}
                              >
                                <Code2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded-md text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                                title="Baixar XML"
                                onClick={() => downloadXml(cte)}
                              >
                                <Download className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 rounded-md text-violet-600 hover:text-violet-700 hover:bg-violet-50"
                            title="Baixar DACTE (PDF)"
                            onClick={() => downloadDacte(cte)}
                          >
                            <FileDown className="h-3.5 w-3.5" />
                          </Button>
                          {cte.status === 'autorizado' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-md text-red-600 hover:text-red-700 hover:bg-red-50"
                              title="Cancelar CT-e"
                              onClick={() => { setCancelModal(cte); setCancelJustificativa('') }}
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {cte.chave_acesso && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-md text-cyan-600 hover:text-cyan-700 hover:bg-cyan-50"
                              title="Consultar status SEFAZ"
                              onClick={() => handleConsultarStatus(cte)}
                              disabled={consultaLoading === cte.id}
                            >
                              <RefreshCw className={`h-3.5 w-3.5 ${consultaLoading === cte.id ? 'animate-spin' : ''}`} />
                            </Button>
                          )}
                          {isError && !cte.chave_acesso && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-md text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                              title="Reprocessar"
                              onClick={() => handleReprocessar(cte)}
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className={`h-7 w-7 rounded-md ${analiseCteId === cte.id ? 'bg-violet-100 text-violet-700' : 'text-violet-600 hover:text-violet-700 hover:bg-violet-50'}`}
                            title="Analise IA"
                            onClick={() => analisarCte(cte)}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                          </Button>
                        </div>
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

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-6 py-4 border-t">
              <p className="text-xs text-muted-foreground">
                Mostrando {page * PAGE_SIZE + 1} a {Math.min((page + 1) * PAGE_SIZE, total)} de {total}
              </p>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                {Array.from({ length: Math.min(totalPages, 5) }).map((_, i) => {
                  const pageNum = page < 3 ? i : page - 2 + i
                  if (pageNum >= totalPages) return null
                  return (
                    <Button
                      key={pageNum}
                      variant={pageNum === page ? 'default' : 'outline'}
                      size="icon"
                      className="h-8 w-8 text-xs"
                      onClick={() => setPage(pageNum)}
                    >
                      {pageNum + 1}
                    </Button>
                  )
                })}
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage(page + 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* XML Modal */}
      <Dialog open={!!xmlModal} onOpenChange={() => setXmlModal(null)}>
        <DialogContent className="max-w-4xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Code2 className="h-5 w-5 text-primary" />
              XML do CT-e
            </DialogTitle>
          </DialogHeader>
          <div className="overflow-auto max-h-[60vh] rounded-xl bg-[oklch(0.15_0.02_260)] p-4">
            <pre className="text-xs text-[oklch(0.85_0.05_160)] font-mono whitespace-pre-wrap break-all leading-relaxed">
              {xmlModal ? formatXml(xmlModal) : ''}
            </pre>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Modal */}
      <Dialog open={!!cancelModal} onOpenChange={() => { if (!cancelLoading) setCancelModal(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700">
              <Ban className="h-5 w-5" />
              Cancelar CT-e #{cancelModal?.numero_cte.padStart(6, '0')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              O cancelamento será enviado à SEFAZ. Esta ação não pode ser desfeita.
            </p>
            <div>
              <label className="text-sm font-medium">Justificativa (mín. 15 caracteres)</label>
              <textarea
                className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm min-h-[80px] focus:outline-none focus:ring-2 focus:ring-ring"
                placeholder="Informe o motivo do cancelamento..."
                value={cancelJustificativa}
                onChange={(e) => setCancelJustificativa(e.target.value)}
                disabled={cancelLoading}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {cancelJustificativa.trim().length}/15 caracteres
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setCancelModal(null)}
                disabled={cancelLoading}
              >
                Voltar
              </Button>
              <Button
                variant="destructive"
                onClick={handleCancelar}
                disabled={cancelLoading || cancelJustificativa.trim().length < 15}
              >
                {cancelLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Cancelando...
                  </>
                ) : (
                  'Confirmar Cancelamento'
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
