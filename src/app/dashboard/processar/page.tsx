'use client'

import { useState, useCallback, useEffect } from 'react'
import { useDropzone } from 'react-dropzone'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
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
import Link from 'next/link'
import {
  FileUp,
  X,
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
  ArrowRight,
  FileSpreadsheet,
  AlertTriangle,
  BadgeDollarSign,
  Package,
} from 'lucide-react'
import { toast } from 'sonner'

type Stage = 'upload' | 'sugestoes' | 'progresso' | 'resultado'

interface Sugestao {
  tipo_doc: string
  confianca: number
  justificativa: string
  total_registros: number
  cfop_sugerido?: string | null
  cst_sugerido?: string | null
  aliquota_icms?: number | null
  valor_total_estimado?: number | null
  observacoes?: string | null
}

interface Job {
  id: string
  tipo_doc: string
  status: string
  total: number
  processados: number
  aprovados: number
  rejeitados_validacao: number
  erros_sefaz: number
  erro_mensagem: string | null
  chunks_total?: number
  chunks_concluidos?: number
  velocidade_por_min?: number
  estimativa_min?: number | null
}

interface DocumentoRow {
  id: string
  tipo_doc: string
  numero: number | null
  chave_acesso: string | null
  status: string
  status_validacao: string
  valor_total: number | null
  erros_validacao: { campo: string; descricao: string }[]
}

const TIPO_META: Record<string, { label: string; cor: string; disponivel: boolean }> = {
  CTE: { label: 'CT-e — Transporte de Cargas', cor: 'bg-emerald-500/10 text-emerald-700 border-emerald-200', disponivel: true },
  NFE: { label: 'NF-e — Produtos', cor: 'bg-blue-500/10 text-blue-700 border-blue-200', disponivel: false },
  NFSE: { label: 'NFS-e — Serviços', cor: 'bg-purple-500/10 text-purple-700 border-purple-200', disponivel: false },
  MDFE: { label: 'MDF-e — Manifesto', cor: 'bg-amber-500/10 text-amber-700 border-amber-200', disponivel: false },
  CTEOS: { label: 'CT-e OS — Outros Serviços', cor: 'bg-cyan-500/10 text-cyan-700 border-cyan-200', disponivel: false },
  BPE: { label: 'BP-e — Passagens', cor: 'bg-pink-500/10 text-pink-700 border-pink-200', disponivel: false },
  NFE3: { label: 'NF3e — Energia Elétrica', cor: 'bg-yellow-500/10 text-yellow-700 border-yellow-200', disponivel: false },
}

function formatBRL(v: number | null | undefined) {
  if (v === null || v === undefined) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

export default function ProcessarPage() {
  const router = useRouter()
  const [stage, setStage] = useState<Stage>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [loteId, setLoteId] = useState<string | null>(null)
  const [perguntaLastMileOpen, setPerguntaLastMileOpen] = useState(false)
  const [importandoLastMile, setImportandoLastMile] = useState(false)
  const [analisando, setAnalisando] = useState(false)
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([])
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())
  const [confirmando, setConfirmando] = useState(false)
  const [jobs, setJobs] = useState<Job[]>([])
  const [documentos, setDocumentos] = useState<DocumentoRow[]>([])
  const [bannerFiscal, setBannerFiscal] = useState<{
    count: number
    economia_mes: number
    economia_ano: number
  } | null>(null)
  const supabase = createClient()

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      setFile(acceptedFiles[0])
    }
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'text/csv': ['.csv'],
      'application/pdf': ['.pdf'],
      'text/plain': ['.txt'],
    },
    maxFiles: 1,
    maxSize: 50 * 1024 * 1024,
  })

  async function handleUploadInicial() {
    if (!file) return
    setUploading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Não autorizado')
      const { data: usuario } = await supabase
        .from('usuarios')
        .select('empresa_id')
        .eq('id', user.id)
        .single()
      if (!usuario?.empresa_id) throw new Error('Sem empresa vinculada')

      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const storagePath = `${usuario.empresa_id}/${Date.now()}-${safeName}`
      const { error: upErr } = await supabase.storage
        .from('arquivos-lotes')
        .upload(storagePath, file, { cacheControl: '3600', upsert: false })
      if (upErr) throw new Error(`Upload falhou: ${upErr.message}`)

      const { data: lote, error: loteErr } = await supabase
        .from('lotes')
        .insert({
          empresa_id: usuario.empresa_id,
          usuario_id: user.id,
          nome_arquivo: file.name,
          storage_path: `arquivos-lotes/${storagePath}`,
          tamanho_bytes: file.size,
          tipo_arquivo: file.name.split('.').pop()?.toLowerCase() || 'xlsx',
          status: 'aguardando',
          total_registros: 0,
          processados: 0,
          erros: 0,
          aprovados: 0,
          ia_analise: {},
        })
        .select('id')
        .single()
      if (loteErr || !lote) throw new Error(`Erro lote: ${loteErr?.message}`)

      setLoteId(lote.id)
      setPerguntaLastMileOpen(true)
    } catch (e) {
      toast.error('Erro', { description: e instanceof Error ? e.message : 'Tente novamente' })
    } finally {
      setUploading(false)
    }
  }

  async function handleImportarLastMile() {
    if (!loteId) return
    setImportandoLastMile(true)
    try {
      const res = await fetch('/api/entregas/importar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lote_id: loteId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Falha na importação')
      toast.success(`${data.total_inseridos} entregas importadas`, {
        description: 'Redirecionando para Last Mile...',
      })
      setPerguntaLastMileOpen(false)
      router.push('/dashboard/last-mile')
    } catch (e) {
      toast.error('Erro ao importar', { description: e instanceof Error ? e.message : '' })
    } finally {
      setImportandoLastMile(false)
    }
  }

  async function continuarFluxoNormal() {
    if (!loteId) return
    setPerguntaLastMileOpen(false)
    setStage('sugestoes')
    setAnalisando(true)
    try {
      const res = await fetch('/api/analisar-arquivo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lote_id: loteId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Falha na análise')

      setSugestoes(data.sugestoes || [])
      const autoSel = new Set<string>(
        (data.sugestoes || [])
          .filter((s: Sugestao) => s.confianca >= 0.7 && TIPO_META[s.tipo_doc]?.disponivel)
          .map((s: Sugestao) => s.tipo_doc)
      )
      setSelecionados(autoSel)
      toast.success(`IA analisou ${data.total_linhas_arquivo} linhas`, {
        description: `${data.sugestoes.length} tipo(s) de documento sugerido(s)`,
      })

      // Dispara análise fiscal em background (demora ~60s)
      fetch('/api/consultor-fiscal/analisar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lote_id: loteId }),
      })
        .then(r => r.json())
        .then(d => {
          if (d.oportunidades && d.oportunidades.length > 0) {
            setBannerFiscal({
              count: d.oportunidades.length,
              economia_mes: d.resumo?.economia_mes || 0,
              economia_ano: d.resumo?.economia_ano || 0,
            })
          }
        })
        .catch(() => undefined)
    } catch (e) {
      toast.error('Erro', { description: e instanceof Error ? e.message : 'Tente novamente' })
      setStage('upload')
    } finally {
      setAnalisando(false)
    }
  }

  function toggleTipo(tipo: string) {
    if (!TIPO_META[tipo]?.disponivel) {
      toast.info('Em breve', { description: `Gerador de ${tipo} ainda não implementado` })
      return
    }
    setSelecionados(prev => {
      const next = new Set(prev)
      if (next.has(tipo)) next.delete(tipo)
      else next.add(tipo)
      return next
    })
  }

  async function handleConfirmar() {
    if (!loteId || selecionados.size === 0) return
    setConfirmando(true)
    try {
      const res = await fetch('/api/confirmar-sugestoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lote_id: loteId,
          tipos_selecionados: Array.from(selecionados),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao confirmar')

      const jobsIniciais: Job[] = data.jobs.map((j: { job_id: string; tipo_doc: string; total: number }) => ({
        id: j.job_id,
        tipo_doc: j.tipo_doc,
        status: 'aguardando',
        total: j.total,
        processados: 0,
        aprovados: 0,
        rejeitados_validacao: 0,
        erros_sefaz: 0,
        erro_mensagem: null,
      }))
      setJobs(jobsIniciais)
      setStage('progresso')
    } catch (e) {
      toast.error('Erro', { description: e instanceof Error ? e.message : '' })
    } finally {
      setConfirmando(false)
    }
  }

  useEffect(() => {
    if (stage !== 'progresso' || jobs.length === 0) return

    const jobIds = jobs.map(j => j.id)
    const filtroIn = `job_id=in.(${jobIds.join(',')})`
    const filtroInJobs = `id=in.(${jobIds.join(',')})`

    // Snapshot inicial uma vez (Realtime só dispara em UPDATEs futuros)
    async function snapshot() {
      const [jobsRes, progRes] = await Promise.all([
        supabase.from('jobs_processamento').select('*').in('id', jobIds),
        supabase
          .from('job_progresso')
          .select('job_id, total, processados, aprovados, erros, chunks_total, chunks_concluidos, velocidade_por_min, estimativa_min')
          .in('job_id', jobIds),
      ])
      const jd = jobsRes.data || []
      const pd = progRes.data || []
      setJobs(prev =>
        prev.map(p => {
          const fresh = jd.find(d => d.id === p.id)
          const prog = pd.find(pr => pr.job_id === p.id)
          return fresh ? {
            ...p,
            ...fresh,
            chunks_total: prog?.chunks_total,
            chunks_concluidos: prog?.chunks_concluidos,
            velocidade_por_min: prog?.velocidade_por_min,
            estimativa_min: prog?.estimativa_min,
            processados: prog?.processados ?? fresh.processados,
            aprovados: prog?.aprovados ?? fresh.aprovados,
            rejeitados_validacao: prog?.erros ?? fresh.rejeitados_validacao,
          } : p
        })
      )
      if (jd.length && jd.every(d => d.status === 'concluido' || d.status === 'erro')) {
        await carregarDocumentos(jobIds)
        setStage('resultado')
      }
    }
    snapshot()

    const channel = supabase
      .channel(`processamento-${jobIds.join('-')}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'job_progresso', filter: filtroIn },
        (payload) => {
          const n = payload.new as Record<string, unknown>
          const jid = n.job_id as string
          setJobs(prev =>
            prev.map(p =>
              p.id === jid
                ? {
                    ...p,
                    processados: Number(n.processados ?? p.processados),
                    aprovados: Number(n.aprovados ?? p.aprovados),
                    rejeitados_validacao: Number(n.erros ?? p.rejeitados_validacao),
                    chunks_total: Number(n.chunks_total ?? p.chunks_total),
                    chunks_concluidos: Number(n.chunks_concluidos ?? p.chunks_concluidos),
                    velocidade_por_min: Number(n.velocidade_por_min ?? p.velocidade_por_min),
                    estimativa_min: n.estimativa_min === null ? null : Number(n.estimativa_min),
                  }
                : p
            )
          )
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'jobs_processamento', filter: filtroInJobs },
        async (payload) => {
          const n = payload.new as Record<string, unknown>
          const jid = n.id as string
          setJobs(prev =>
            prev.map(p =>
              p.id === jid
                ? { ...p, status: String(n.status || p.status), erro_mensagem: (n.erro_mensagem as string | null) ?? null }
                : p
            )
          )
          // Ao fechar um job, checamos se todos terminaram
          const { data } = await supabase
            .from('jobs_processamento')
            .select('id, status')
            .in('id', jobIds)
          if (data && data.every(d => d.status === 'concluido' || d.status === 'erro')) {
            await carregarDocumentos(jobIds)
            setStage('resultado')
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [stage, jobs.length])

  async function carregarDocumentos(jobIds: string[]) {
    const { data } = await supabase
      .from('documentos')
      .select('id, tipo_doc, numero, chave_acesso, status, status_validacao, valor_total, erros_validacao')
      .in('job_id', jobIds)
      .order('created_at', { ascending: true })
      .limit(500)
    if (data) setDocumentos(data as DocumentoRow[])
  }

  function resetar() {
    setStage('upload')
    setFile(null)
    setLoteId(null)
    setSugestoes([])
    setSelecionados(new Set())
    setJobs([])
    setDocumentos([])
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <StageHeader stage={stage} />

      {bannerFiscal && (
        <div className="rounded-xl border border-emerald-300 bg-gradient-to-br from-emerald-50 via-emerald-50/50 to-white p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-500 flex items-center justify-center shrink-0">
              <BadgeDollarSign className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold text-emerald-800">
                💡 Encontramos {bannerFiscal.count} oportunidade(s) de economia fiscal
              </p>
              <p className="text-xs text-emerald-700 mt-0.5">
                Potencial: <span className="font-bold">{formatBRL(bannerFiscal.economia_mes)}/mês</span>
                {' · '}
                <span className="font-bold">{formatBRL(bannerFiscal.economia_ano)}/ano</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/consultor-fiscal"
              className="text-xs font-semibold text-emerald-800 hover:text-emerald-900 flex items-center gap-1"
            >
              ver detalhes <ArrowRight className="h-3 w-3" />
            </Link>
            <button onClick={() => setBannerFiscal(null)} className="text-emerald-700/60 hover:text-emerald-900">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {stage === 'upload' && (
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base">Upload de Arquivo</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  A IA vai ler o arquivo e sugerir quais documentos fiscais gerar
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              {...getRootProps()}
              className={`relative border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all ${
                isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
              }`}
            >
              <input {...getInputProps()} />
              <div className="flex flex-col items-center">
                <div className="h-16 w-16 rounded-2xl flex items-center justify-center mb-4 bg-muted">
                  <FileUp className="h-8 w-8 text-muted-foreground" />
                </div>
                <p className="text-sm font-semibold mb-1">
                  {isDragActive ? 'Solte aqui' : 'Arraste ou clique para selecionar'}
                </p>
                <div className="flex gap-2 mt-2">
                  {['XLSX', 'CSV', 'PDF', 'TXT'].map(t => (
                    <span key={t} className="px-2 py-0.5 rounded bg-muted text-[10px] font-semibold">
                      {t}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {file && (
              <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50 border">
                <FileSpreadsheet className="h-6 w-6 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(file.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>
                <button onClick={() => setFile(null)}>
                  <X className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                </button>
              </div>
            )}

            <Button
              onClick={handleUploadInicial}
              disabled={!file || uploading}
              className="w-full h-12"
              size="lg"
            >
              {uploading ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Enviando...</>
              ) : (
                <><Sparkles className="h-4 w-4 mr-2" /> Analisar com IA <ArrowRight className="h-4 w-4 ml-2" /></>
              )}
            </Button>
          </CardContent>
        </Card>
      )}

      {stage === 'sugestoes' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sugestões da IA</CardTitle>
            <p className="text-xs text-muted-foreground">
              Selecione os tipos de documento que deseja gerar com os dados deste arquivo.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {analisando && (
              <div className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                IA lendo seu arquivo e avaliando tipos de documento...
              </div>
            )}
            {!analisando && sugestoes.length === 0 && (
              <div className="text-sm text-muted-foreground py-4">
                A IA não encontrou nenhum tipo de documento viável para estes dados.
              </div>
            )}
            {sugestoes.map(s => {
              const meta = TIPO_META[s.tipo_doc]
              const selecionado = selecionados.has(s.tipo_doc)
              const alta = s.confianca >= 0.7
              return (
                <div
                  key={s.tipo_doc}
                  className={`rounded-xl border p-4 cursor-pointer transition-all ${
                    selecionado ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/30'
                  } ${!meta?.disponivel ? 'opacity-60' : ''}`}
                  onClick={() => toggleTipo(s.tipo_doc)}
                >
                  <div className="flex items-start gap-4">
                    <div className="mt-1">
                      {selecionado ? (
                        <CheckCircle2 className="h-5 w-5 text-primary" />
                      ) : (
                        <div className="h-5 w-5 rounded-full border-2 border-muted-foreground/30" />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge className={meta?.cor}>{meta?.label || s.tipo_doc}</Badge>
                        <Badge variant="outline" className={alta ? 'text-emerald-700 border-emerald-300' : 'text-amber-700 border-amber-300'}>
                          Confiança {Math.round(s.confianca * 100)}%
                        </Badge>
                        {!meta?.disponivel && (
                          <Badge variant="outline" className="text-xs">Em breve</Badge>
                        )}
                      </div>
                      <p className="text-sm mt-2">{s.justificativa}</p>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 text-xs">
                        {s.cfop_sugerido && <Info label="CFOP" value={s.cfop_sugerido} />}
                        {s.cst_sugerido && <Info label="CST" value={s.cst_sugerido} />}
                        {s.aliquota_icms !== null && s.aliquota_icms !== undefined && (
                          <Info label="ICMS" value={`${s.aliquota_icms}%`} />
                        )}
                        <Info label="Registros" value={s.total_registros.toLocaleString('pt-BR')} />
                      </div>
                      {s.valor_total_estimado !== null && s.valor_total_estimado !== undefined && (
                        <p className="text-xs text-muted-foreground mt-2">
                          Valor estimado: <span className="font-semibold text-foreground">{formatBRL(s.valor_total_estimado)}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
            {!analisando && sugestoes.length > 0 && (
              <div className="flex gap-2 pt-2">
                <Button variant="outline" onClick={resetar}>Voltar</Button>
                <Button
                  onClick={handleConfirmar}
                  disabled={selecionados.size === 0 || confirmando}
                  className="flex-1"
                >
                  {confirmando ? (
                    <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Criando jobs...</>
                  ) : (
                    <>Gerar {selecionados.size} tipo(s) de documento <ArrowRight className="h-4 w-4 ml-2" /></>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {stage === 'progresso' && (
        <div className="space-y-4">
          {jobs.map(j => {
            const meta = TIPO_META[j.tipo_doc]
            const pct = j.total > 0 ? Math.round((j.processados / j.total) * 100) : 0
            return (
              <Card key={j.id}>
                <CardContent className="pt-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {j.status === 'processando' ? (
                        <Loader2 className="h-5 w-5 text-blue-600 animate-spin" />
                      ) : j.status === 'concluido' ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : j.status === 'erro' ? (
                        <XCircle className="h-5 w-5 text-red-600" />
                      ) : (
                        <Loader2 className="h-5 w-5 text-muted-foreground" />
                      )}
                      <div>
                        <p className="text-sm font-semibold">{meta?.label || j.tipo_doc}</p>
                        <p className="text-xs text-muted-foreground">
                          {j.status === 'aguardando' && 'Aguardando worker...'}
                          {j.status === 'processando' && (
                            <>
                              {j.processados} / {j.total} processados
                              {j.chunks_total !== undefined && (
                                <> · chunks {j.chunks_concluidos || 0}/{j.chunks_total}</>
                              )}
                              {j.velocidade_por_min !== undefined && j.velocidade_por_min > 0 && (
                                <> · {j.velocidade_por_min}/min</>
                              )}
                              {j.estimativa_min !== null && j.estimativa_min !== undefined && j.estimativa_min > 0 && (
                                <> · ~{j.estimativa_min}min restantes</>
                              )}
                            </>
                          )}
                          {j.status === 'concluido' && 'Concluído'}
                          {j.status === 'erro' && j.erro_mensagem}
                        </p>
                      </div>
                    </div>
                    <span className="text-2xl font-bold text-primary">{pct}%</span>
                  </div>
                  <Progress value={pct} className="h-2" />
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <Mini label="Total" value={j.total} />
                    <Mini label="Aprovados" value={j.aprovados} color="text-emerald-600" />
                    <Mini label="Reprov. validação" value={j.rejeitados_validacao} color="text-amber-600" />
                    <Mini label="Erros SEFAZ" value={j.erros_sefaz} color="text-red-600" />
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={perguntaLastMileOpen} onOpenChange={setPerguntaLastMileOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" />
              É planilha Last Mile?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Planilhas Shopee de transporte last mile seguem para o módulo de revisão de entregas antes
            de gerar os CT-es. Caso contrário, a IA vai analisar o arquivo no fluxo padrão.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={continuarFluxoNormal}
              disabled={importandoLastMile}
            >
              Não, fluxo normal
            </Button>
            <Button
              onClick={handleImportarLastMile}
              disabled={importandoLastMile}
              className="bg-gradient-to-r from-emerald-600 to-emerald-700 text-white"
            >
              {importandoLastMile ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Importando...</>
              ) : (
                <><Package className="h-4 w-4 mr-2" /> Sim, importar entregas</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {stage === 'resultado' && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Documentos gerados</CardTitle>
              <Button size="sm" variant="outline" onClick={resetar}>Novo arquivo</Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Tipo</TableHead>
                  <TableHead>Número</TableHead>
                  <TableHead>Chave</TableHead>
                  <TableHead>Validação</TableHead>
                  <TableHead>Valor</TableHead>
                  <TableHead className="pr-6">Erros</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documentos.map(d => (
                  <TableRow key={d.id}>
                    <TableCell className="pl-6">
                      <Badge className={TIPO_META[d.tipo_doc]?.cor || ''}>{d.tipo_doc}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{d.numero || '—'}</TableCell>
                    <TableCell className="font-mono text-xs truncate max-w-48">{d.chave_acesso || '—'}</TableCell>
                    <TableCell>
                      {d.status_validacao === 'aprovado' ? (
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700">Aprovado</Badge>
                      ) : d.status_validacao === 'reprovado' ? (
                        <Badge variant="outline" className="bg-red-500/10 text-red-700">
                          <AlertTriangle className="h-3 w-3 mr-1" />
                          Reprovado
                        </Badge>
                      ) : (
                        <Badge variant="outline">{d.status_validacao}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-sm">{formatBRL(d.valor_total)}</TableCell>
                    <TableCell className="pr-6 text-xs text-red-600 max-w-64 truncate">
                      {d.erros_validacao?.length
                        ? d.erros_validacao.map(e => e.descricao).join('; ')
                        : '—'}
                    </TableCell>
                  </TableRow>
                ))}
                {documentos.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">
                      Nenhum documento gerado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function StageHeader({ stage }: { stage: Stage }) {
  const etapas: { id: Stage; label: string }[] = [
    { id: 'upload', label: '1. Upload' },
    { id: 'sugestoes', label: '2. Sugestões' },
    { id: 'progresso', label: '3. Processamento' },
    { id: 'resultado', label: '4. Resultado' },
  ]
  const idxAtual = etapas.findIndex(e => e.id === stage)
  return (
    <div className="flex items-center gap-2 text-xs">
      {etapas.map((e, i) => (
        <div key={e.id} className="flex items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full border ${
              i === idxAtual
                ? 'bg-primary text-primary-foreground border-primary'
                : i < idxAtual
                ? 'bg-muted text-foreground border-border'
                : 'text-muted-foreground border-border'
            }`}
          >
            {e.label}
          </span>
          {i < etapas.length - 1 && <span className="text-muted-foreground">→</span>}
        </div>
      ))}
    </div>
  )
}

function Info({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold">{value}</p>
    </div>
  )
}

function Mini({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="rounded-lg bg-muted/50 p-2">
      <p className={`text-lg font-bold ${color || ''}`}>{value}</p>
      <p className="text-[10px] font-semibold uppercase text-muted-foreground">{label}</p>
    </div>
  )
}
