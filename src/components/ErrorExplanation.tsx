'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RotateCw,
  Sparkles,
  ShieldAlert,
} from 'lucide-react'
import { toast } from 'sonner'

type Tipo = 'autocorrigivel' | 'explicar' | 'escalona'

export interface AnaliseErro {
  tipo: Tipo
  codigo_erro: string
  campo_afetado: string
  mensagem_cliente: string
  valor_antes?: string | null
  valor_depois?: string | null
  tem_correcao_automatica?: boolean
}

interface Props {
  docId: string
  status: string
  codigoRetorno?: string | null
  mensagemRetorno?: string | null
  ultimoErro?: string | null
  onReprocessar?: () => void
}

const TONE: Record<Tipo, { className: string; Icon: typeof AlertCircle; label: string }> = {
  autocorrigivel: {
    className: 'bg-emerald-500/10 text-emerald-700 border-emerald-300',
    Icon: CheckCircle2,
    label: 'Resolvido automaticamente',
  },
  explicar: {
    className: 'bg-amber-500/10 text-amber-700 border-amber-300',
    Icon: AlertTriangle,
    label: 'Ação necessária',
  },
  escalona: {
    className: 'bg-red-500/10 text-red-700 border-red-300',
    Icon: ShieldAlert,
    label: 'Suporte humano',
  },
}

export function ErrorExplanation({
  docId,
  status,
  codigoRetorno,
  mensagemRetorno,
  ultimoErro,
  onReprocessar,
}: Props) {
  const [loading, setLoading] = useState(false)
  const [analise, setAnalise] = useState<AnaliseErro | null>(null)

  const isErro = status === 'erro_sefaz' || status === 'rejeicao' || status === 'erro_validacao'
  const mostrarAutoOk = mensagemRetorno?.toLowerCase().startsWith('autocorrigido')

  if (mostrarAutoOk) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3">
        <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
        <div className="text-sm">
          <Badge variant="outline" className={TONE.autocorrigivel.className}>
            {TONE.autocorrigivel.label}
          </Badge>
          <p className="mt-1.5 text-emerald-900">{mensagemRetorno}</p>
        </div>
      </div>
    )
  }

  if (!isErro) return null

  async function analisar() {
    setLoading(true)
    try {
      const res = await fetch('/api/reprocessar-rejeicao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doc_id: docId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro')
      setAnalise(data as AnaliseErro)
      if (data.tipo === 'autocorrigivel' && data.tem_correcao_automatica && onReprocessar) {
        toast.success('Correção pronta', {
          description: `${data.campo_afetado}: ${data.valor_antes} → ${data.valor_depois}`,
        })
      }
    } catch (e) {
      toast.error('Não foi possível analisar', {
        description: e instanceof Error ? e.message : '',
      })
    } finally {
      setLoading(false)
    }
  }

  if (analise) {
    const meta = TONE[analise.tipo]
    return (
      <div className={`rounded-lg border p-3 ${meta.className}`}>
        <div className="flex items-start gap-2">
          <meta.Icon className="h-4 w-4 mt-0.5 shrink-0" />
          <div className="flex-1 text-sm space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="outline" className={meta.className}>{meta.label}</Badge>
              <span className="text-xs opacity-70">
                Código SEFAZ {analise.codigo_erro} · {analise.campo_afetado}
              </span>
            </div>
            <p className="leading-relaxed">{analise.mensagem_cliente}</p>
            {analise.valor_antes && analise.valor_depois && (
              <p className="text-xs font-mono">
                {analise.valor_antes} → {analise.valor_depois}
              </p>
            )}
            {(analise.tipo === 'explicar' || analise.tipo === 'escalona') && onReprocessar && (
              <Button
                size="sm"
                variant="outline"
                onClick={onReprocessar}
                className="mt-1 h-7 text-xs"
              >
                <RotateCw className="h-3 w-3 mr-1" />
                Reprocessar após corrigir
              </Button>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/50 p-3">
      <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
      <div className="flex-1 text-sm space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="outline" className="bg-red-500/10 text-red-700 border-red-300">
            Rejeitado
          </Badge>
          {codigoRetorno && (
            <span className="text-xs opacity-70 font-mono">cStat {codigoRetorno}</span>
          )}
        </div>
        <p className="text-red-900 leading-relaxed">
          {mensagemRetorno || ultimoErro || 'Documento foi rejeitado pela SEFAZ.'}
        </p>
        <Button size="sm" variant="outline" onClick={analisar} disabled={loading} className="h-7 text-xs">
          {loading ? (
            <><Loader2 className="h-3 w-3 mr-1 animate-spin" /> Analisando...</>
          ) : (
            <><Sparkles className="h-3 w-3 mr-1" /> Explicar com IA</>
          )}
        </Button>
      </div>
    </div>
  )
}
