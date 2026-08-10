'use client'

import { useEffect, useState, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { FileText, Search, Loader2 } from 'lucide-react'

interface DocumentoRow {
  id: string
  tipo_doc: string
  numero: number | null
  chave_acesso: string | null
  status: string
  status_validacao: string
  valor_total: number | null
  created_at: string
  dados: Record<string, unknown>
}

const TIPOS_COR: Record<string, string> = {
  CTE: 'bg-emerald-500/10 text-emerald-700 border-emerald-200',
  NFE: 'bg-blue-500/10 text-blue-700 border-blue-200',
  NFSE: 'bg-purple-500/10 text-purple-700 border-purple-200',
  MDFE: 'bg-amber-500/10 text-amber-700 border-amber-200',
  CTEOS: 'bg-cyan-500/10 text-cyan-700 border-cyan-200',
  BPE: 'bg-pink-500/10 text-pink-700 border-pink-200',
  NFE3: 'bg-yellow-500/10 text-yellow-700 border-yellow-200',
}

function formatBRL(v: number | null | undefined) {
  if (v === null || v === undefined) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v)
}

export default function DocumentosPage() {
  const [docs, setDocs] = useState<DocumentoRow[]>([])
  const [loading, setLoading] = useState(true)
  const [filtroTipo, setFiltroTipo] = useState<string>('all')
  const [filtroStatus, setFiltroStatus] = useState<string>('all')
  const [busca, setBusca] = useState('')
  const [total, setTotal] = useState(0)
  const supabase = createClient()

  const carregar = useCallback(async () => {
    setLoading(true)
    let query = supabase
      .from('documentos')
      // count='estimated' evita statement_timeout em volumes >100k
      .select('id, tipo_doc, numero, chave_acesso, status, status_validacao, valor_total, created_at, dados', {
        count: 'estimated',
      })
      .order('created_at', { ascending: false })
      .limit(200)

    if (filtroTipo !== 'all') query = query.eq('tipo_doc', filtroTipo)
    if (filtroStatus !== 'all') query = query.eq('status', filtroStatus)

    const { data, count } = await query
    setDocs((data as DocumentoRow[]) || [])
    setTotal(count || 0)
    setLoading(false)
  }, [filtroTipo, filtroStatus, supabase])

  useEffect(() => {
    carregar()
  }, [carregar])

  const docsFiltrados = busca
    ? docs.filter(d => {
        const b = busca.toLowerCase()
        return (
          String(d.numero || '').includes(b) ||
          (d.chave_acesso || '').toLowerCase().includes(b) ||
          JSON.stringify(d.dados).toLowerCase().includes(b)
        )
      })
    : docs

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <FileText className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold">Documentos Fiscais</h1>
          <p className="text-sm text-muted-foreground">
            Todos os tipos — {total} documento(s) total
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Filtros</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por número, chave ou qualquer campo..."
                value={busca}
                onChange={e => setBusca(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={filtroTipo} onValueChange={v => v && setFiltroTipo(v)}>
              <SelectTrigger><SelectValue placeholder="Tipo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                <SelectItem value="CTE">CT-e</SelectItem>
                <SelectItem value="NFE">NF-e</SelectItem>
                <SelectItem value="NFSE">NFS-e</SelectItem>
                <SelectItem value="MDFE">MDF-e</SelectItem>
                <SelectItem value="CTEOS">CT-e OS</SelectItem>
                <SelectItem value="BPE">BP-e</SelectItem>
                <SelectItem value="NFE3">NF3e</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filtroStatus} onValueChange={v => v && setFiltroStatus(v)}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                <SelectItem value="rascunho">Rascunho</SelectItem>
                <SelectItem value="autorizado">Autorizado</SelectItem>
                <SelectItem value="rejeitado">Rejeitado</SelectItem>
                <SelectItem value="cancelado">Cancelado</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Tipo</TableHead>
                  <TableHead>Número</TableHead>
                  <TableHead>Chave</TableHead>
                  <TableHead>Validação</TableHead>
                  <TableHead>Status SEFAZ</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="pr-6">Criado em</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {docsFiltrados.map(d => (
                  <TableRow key={d.id}>
                    <TableCell className="pl-6">
                      <Badge className={TIPOS_COR[d.tipo_doc] || ''}>{d.tipo_doc}</Badge>
                    </TableCell>
                    <TableCell className="font-mono text-sm">{d.numero || '—'}</TableCell>
                    <TableCell className="font-mono text-xs truncate max-w-40">
                      {d.chave_acesso || '—'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          d.status_validacao === 'aprovado'
                            ? 'bg-emerald-500/10 text-emerald-700'
                            : d.status_validacao === 'reprovado'
                            ? 'bg-red-500/10 text-red-700'
                            : ''
                        }
                      >
                        {d.status_validacao}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{d.status}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm">
                      {formatBRL(d.valor_total)}
                    </TableCell>
                    <TableCell className="pr-6 text-xs text-muted-foreground">
                      {new Date(d.created_at).toLocaleString('pt-BR')}
                    </TableCell>
                  </TableRow>
                ))}
                {docsFiltrados.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-sm text-muted-foreground">
                      Nenhum documento encontrado.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
