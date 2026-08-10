'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  Ban,
  Mail,
  Calendar,
  CreditCard,
  Shield,
  Loader2,
  AlertTriangle,
  Plus,
  Search,
} from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { toast } from 'sonner'

interface Empresa {
  id: string
  cnpj: string
  razao_social: string
  nome_fantasia: string
  email: string
  status: string
  plano: string
  ambiente_sefaz: string
  created_at: string
}

type Acao = 'aprovar' | 'rejeitar' | 'suspender'

const statusTabs = [
  { value: 'pendente', label: 'Pendentes', icon: Clock },
  { value: 'ativa', label: 'Ativas', icon: CheckCircle2 },
  { value: 'suspensa', label: 'Suspensas', icon: Ban },
  { value: 'rejeitada', label: 'Rejeitadas', icon: XCircle },
]

const statusBadge: Record<string, { label: string; className: string }> = {
  pendente: { label: 'Pendente', className: 'bg-amber-500/10 text-amber-700 border-amber-200' },
  ativa: { label: 'Ativa', className: 'bg-emerald-500/10 text-emerald-700 border-emerald-200' },
  suspensa: { label: 'Suspensa', className: 'bg-orange-500/10 text-orange-700 border-orange-200' },
  rejeitada: { label: 'Rejeitada', className: 'bg-red-500/10 text-red-700 border-red-200' },
}

export default function AdminEmpresasPage() {
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('pendente')
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [dialogOpen, setDialogOpen] = useState(false)
  const [selectedEmpresa, setSelectedEmpresa] = useState<Empresa | null>(null)
  const [acao, setAcao] = useState<Acao>('aprovar')
  const [motivo, setMotivo] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [novaOpen, setNovaOpen] = useState(false)
  const [novaCnpj, setNovaCnpj] = useState('')
  const [buscandoCnpj, setBuscandoCnpj] = useState(false)
  const [novaForm, setNovaForm] = useState({
    razao_social: '', nome_fantasia: '', email: '',
    logradouro: '', numero_end: '', bairro: '', municipio: '', uf: '', cep: '',
    codigo_ibge: '', ie: '', plano: 'basico',
  })
  const [salvandoEmpresa, setSalvandoEmpresa] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    fetchEmpresas()
    fetchCounts()
  }, [activeTab])

  async function fetchEmpresas() {
    setLoading(true)
    const { data } = await supabase
      .from('empresas')
      .select('*')
      .eq('status', activeTab)
      .order('created_at', { ascending: false })

    setEmpresas(data || [])
    setLoading(false)
  }

  async function fetchCounts() {
    const results = await Promise.all(
      statusTabs.map((tab) =>
        supabase
          .from('empresas')
          .select('id', { count: 'exact', head: true })
          .eq('status', tab.value)
      )
    )

    const newCounts: Record<string, number> = {}
    statusTabs.forEach((tab, i) => {
      newCounts[tab.value] = results[i].count || 0
    })
    setCounts(newCounts)
  }

  function openDialog(empresa: Empresa, acaoType: Acao) {
    setSelectedEmpresa(empresa)
    setAcao(acaoType)
    setMotivo('')
    setDialogOpen(true)
  }

  async function handleConfirmar() {
    if (!selectedEmpresa) return
    if ((acao === 'rejeitar' || acao === 'suspender') && !motivo.trim()) {
      toast.error('Motivo obrigatorio', {
        description: 'Informe o motivo da acao.',
      })
      return
    }

    setSubmitting(true)

    try {
      const { error } = await supabase.rpc('aprovar_empresa', {
        p_empresa_id: selectedEmpresa.id,
        p_acao: acao === 'aprovar' ? 'aprovar' : acao === 'rejeitar' ? 'rejeitar' : 'suspender',
        p_motivo: motivo || null,
      })

      if (error) throw error

      toast.success(
        acao === 'aprovar'
          ? 'Empresa aprovada!'
          : acao === 'rejeitar'
          ? 'Empresa rejeitada'
          : 'Empresa suspensa',
        { description: selectedEmpresa.razao_social }
      )

      setDialogOpen(false)
      fetchEmpresas()
      fetchCounts()
    } catch (error) {
      toast.error('Erro ao executar acao', {
        description: error instanceof Error ? error.message : 'Tente novamente',
      })
    } finally {
      setSubmitting(false)
    }
  }

  function formatCnpj(cnpj: string) {
    return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
  }

  function aplicarMascaraCnpj(v: string) {
    const d = v.replace(/\D/g, '').slice(0, 14)
    if (d.length <= 2) return d
    if (d.length <= 5) return `${d.slice(0,2)}.${d.slice(2)}`
    if (d.length <= 8) return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5)}`
    if (d.length <= 12) return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8)}`
    return `${d.slice(0,2)}.${d.slice(2,5)}.${d.slice(5,8)}/${d.slice(8,12)}-${d.slice(12)}`
  }

  async function buscarCnpj() {
    const digitos = novaCnpj.replace(/\D/g, '')
    if (digitos.length !== 14) {
      toast.error('CNPJ incompleto', { description: 'Digite os 14 dígitos' })
      return
    }
    setBuscandoCnpj(true)
    try {
      const res = await fetch(`/api/cnpj/${digitos}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao consultar')
      setNovaForm(prev => ({
        ...prev,
        razao_social: data.razao_social || '',
        nome_fantasia: data.nome_fantasia || '',
        email: data.email || '',
        logradouro: data.logradouro || '',
        numero_end: data.numero || '',
        bairro: data.bairro || '',
        municipio: data.municipio || '',
        uf: data.uf || '',
        cep: data.cep || '',
        codigo_ibge: data.codigo_ibge || '',
      }))
      toast.success(`Encontrado: ${data.razao_social}`)
    } catch (e) {
      toast.error('Não foi possível consultar CNPJ', {
        description: e instanceof Error ? e.message : '',
      })
    } finally {
      setBuscandoCnpj(false)
    }
  }

  async function salvarNovaEmpresa() {
    const digitos = novaCnpj.replace(/\D/g, '')
    if (digitos.length !== 14 || !novaForm.razao_social) {
      toast.error('Dados incompletos', { description: 'CNPJ e razão social são obrigatórios' })
      return
    }
    setSalvandoEmpresa(true)
    try {
      const { error } = await supabase.from('empresas').insert({
        cnpj: digitos,
        razao_social: novaForm.razao_social,
        nome_fantasia: novaForm.nome_fantasia || null,
        email_contato: novaForm.email || null,
        logradouro: novaForm.logradouro || null,
        numero_end: novaForm.numero_end || null,
        bairro: novaForm.bairro || null,
        municipio: novaForm.municipio || null,
        uf: novaForm.uf || null,
        cep: novaForm.cep || null,
        codigo_ibge: novaForm.codigo_ibge || null,
        ie: novaForm.ie || null,
        plano: novaForm.plano,
        status: 'pendente',
        ambiente_sefaz: 'homologacao',
      })
      if (error) throw error
      toast.success('Empresa cadastrada', { description: novaForm.razao_social })
      setNovaOpen(false)
      setNovaCnpj('')
      setNovaForm({
        razao_social: '', nome_fantasia: '', email: '',
        logradouro: '', numero_end: '', bairro: '', municipio: '', uf: '', cep: '',
        codigo_ibge: '', ie: '', plano: 'basico',
      })
      fetchEmpresas()
      fetchCounts()
    } catch (e) {
      toast.error('Erro ao salvar', { description: e instanceof Error ? e.message : '' })
    } finally {
      setSalvandoEmpresa(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Gerenciar Empresas</h1>
            <p className="text-sm text-muted-foreground">Aprove, rejeite ou suspenda empresas cadastradas</p>
          </div>
        </div>
        <Button onClick={() => setNovaOpen(true)} className="shadow-sm">
          <Plus className="h-4 w-4 mr-2" />
          Nova empresa
        </Button>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="h-11 p-1 bg-muted/50">
          {statusTabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="data-[state=active]:shadow-sm gap-2 px-4"
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
              {(counts[tab.value] || 0) > 0 && (
                <span className={`ml-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  tab.value === 'pendente'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-muted text-muted-foreground'
                }`}>
                  {counts[tab.value]}
                </span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        {statusTabs.map((tab) => (
          <TabsContent key={tab.value} value={tab.value} className="mt-4">
            {loading ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {[1, 2, 3].map((i) => (
                  <Card key={i} className="animate-pulse">
                    <CardContent className="pt-6">
                      <div className="h-32 bg-muted rounded-lg" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : empresas.length === 0 ? (
              <Card className="border bg-card">
                <CardContent className="flex flex-col items-center justify-center py-16">
                  <Building2 className="h-12 w-12 text-muted-foreground/20 mb-4" />
                  <p className="font-semibold text-muted-foreground">Nenhuma empresa {tab.label.toLowerCase()}</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">As empresas aparecerão aqui conforme o status</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {empresas.map((empresa) => (
                  <Card key={empresa.id} className="border bg-card hover:shadow-md transition-shadow group">
                    <CardContent className="pt-6">
                      <div className="space-y-4">
                        {/* Header */}
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                              <Building2 className="h-5 w-5 text-primary" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-bold text-sm truncate">{empresa.razao_social}</h3>
                              {empresa.nome_fantasia && (
                                <p className="text-xs text-muted-foreground truncate">{empresa.nome_fantasia}</p>
                              )}
                            </div>
                          </div>
                          <Badge variant="outline" className={`text-[10px] shrink-0 ${statusBadge[empresa.status]?.className}`}>
                            {statusBadge[empresa.status]?.label}
                          </Badge>
                        </div>

                        {/* Details */}
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <CreditCard className="h-3.5 w-3.5 shrink-0" />
                            <span className="font-mono">{formatCnpj(empresa.cnpj)}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Mail className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{empresa.email}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Calendar className="h-3.5 w-3.5 shrink-0" />
                            <span>{format(new Date(empresa.created_at), "dd/MM/yyyy", { locale: ptBR })}</span>
                          </div>
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <Shield className="h-3.5 w-3.5 shrink-0" />
                            <span className="capitalize">{empresa.plano || 'Basico'}</span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 pt-1">
                          {empresa.status === 'pendente' && (
                            <>
                              <Button
                                size="sm"
                                className="flex-1 h-9 text-xs bg-emerald-600 hover:bg-emerald-700 shadow-sm"
                                onClick={() => openDialog(empresa, 'aprovar')}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                                Aprovar
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-1 h-9 text-xs text-red-600 border-red-200 hover:bg-red-50"
                                onClick={() => openDialog(empresa, 'rejeitar')}
                              >
                                <XCircle className="h-3.5 w-3.5 mr-1.5" />
                                Rejeitar
                              </Button>
                            </>
                          )}
                          {empresa.status === 'ativa' && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-9 text-xs text-orange-600 border-orange-200 hover:bg-orange-50"
                              onClick={() => openDialog(empresa, 'suspender')}
                            >
                              <Ban className="h-3.5 w-3.5 mr-1.5" />
                              Suspender
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {/* Confirmation Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {acao === 'aprovar' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : acao === 'rejeitar' ? (
                <XCircle className="h-5 w-5 text-red-600" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-orange-600" />
              )}
              {acao === 'aprovar'
                ? 'Aprovar Empresa'
                : acao === 'rejeitar'
                ? 'Rejeitar Empresa'
                : 'Suspender Empresa'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-muted/50">
              <p className="text-sm font-semibold">{selectedEmpresa?.razao_social}</p>
              <p className="text-xs text-muted-foreground font-mono mt-0.5">
                {selectedEmpresa ? formatCnpj(selectedEmpresa.cnpj) : ''}
              </p>
            </div>

            {(acao === 'rejeitar' || acao === 'suspender') && (
              <div className="space-y-2">
                <Label className="text-sm font-medium">
                  Motivo <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Informe o motivo..."
                  rows={3}
                  className="resize-none"
                />
              </div>
            )}

            {acao === 'aprovar' && (
              <div className="space-y-2">
                <Label className="text-sm font-medium">Observacao (opcional)</Label>
                <Textarea
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Adicione uma observacao..."
                  rows={2}
                  className="resize-none"
                />
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button
              onClick={handleConfirmar}
              disabled={submitting}
              className={
                acao === 'aprovar'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : acao === 'rejeitar'
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-orange-600 hover:bg-orange-700'
              }
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : null}
              {acao === 'aprovar'
                ? 'Confirmar Aprovacao'
                : acao === 'rejeitar'
                ? 'Confirmar Rejeicao'
                : 'Confirmar Suspensao'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Nova Empresa Dialog com CNPJ lookup */}
      <Dialog open={novaOpen} onOpenChange={setNovaOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-primary" />
              Nova Empresa
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-2">
              <Label className="text-sm font-medium">CNPJ</Label>
              <div className="flex gap-2">
                <Input
                  value={novaCnpj}
                  onChange={e => setNovaCnpj(aplicarMascaraCnpj(e.target.value))}
                  placeholder="XX.XXX.XXX/XXXX-XX"
                  className="font-mono"
                  maxLength={18}
                />
                <Button
                  onClick={buscarCnpj}
                  disabled={buscandoCnpj || novaCnpj.replace(/\D/g, '').length !== 14}
                  variant="outline"
                >
                  {buscandoCnpj ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <><Search className="h-4 w-4 mr-1" /> Buscar</>
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Ao buscar, os dados são preenchidos pela Receita Federal (BrasilAPI)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Razão Social *</Label>
                <Input
                  value={novaForm.razao_social}
                  onChange={e => setNovaForm(f => ({ ...f, razao_social: e.target.value }))}
                  className="h-9 text-sm mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Nome Fantasia</Label>
                <Input
                  value={novaForm.nome_fantasia}
                  onChange={e => setNovaForm(f => ({ ...f, nome_fantasia: e.target.value }))}
                  className="h-9 text-sm mt-1"
                />
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Email</Label>
                <Input
                  value={novaForm.email}
                  onChange={e => setNovaForm(f => ({ ...f, email: e.target.value }))}
                  className="h-9 text-sm mt-1"
                  type="email"
                />
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Logradouro</Label>
                <Input
                  value={novaForm.logradouro}
                  onChange={e => setNovaForm(f => ({ ...f, logradouro: e.target.value }))}
                  className="h-9 text-sm mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Número</Label>
                <Input
                  value={novaForm.numero_end}
                  onChange={e => setNovaForm(f => ({ ...f, numero_end: e.target.value }))}
                  className="h-9 text-sm mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Bairro</Label>
                <Input
                  value={novaForm.bairro}
                  onChange={e => setNovaForm(f => ({ ...f, bairro: e.target.value }))}
                  className="h-9 text-sm mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Município</Label>
                <Input
                  value={novaForm.municipio}
                  onChange={e => setNovaForm(f => ({ ...f, municipio: e.target.value }))}
                  className="h-9 text-sm mt-1"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">UF</Label>
                  <Input
                    value={novaForm.uf}
                    onChange={e => setNovaForm(f => ({ ...f, uf: e.target.value.toUpperCase().slice(0, 2) }))}
                    className="h-9 text-sm mt-1"
                    maxLength={2}
                  />
                </div>
                <div>
                  <Label className="text-xs">CEP</Label>
                  <Input
                    value={novaForm.cep}
                    onChange={e => setNovaForm(f => ({ ...f, cep: e.target.value.replace(/\D/g, '').slice(0, 8) }))}
                    className="h-9 text-sm mt-1"
                    maxLength={8}
                  />
                </div>
              </div>
              <div>
                <Label className="text-xs">Inscrição Estadual</Label>
                <Input
                  value={novaForm.ie}
                  onChange={e => setNovaForm(f => ({ ...f, ie: e.target.value }))}
                  className="h-9 text-sm mt-1"
                  placeholder="ex: 123456789012"
                />
              </div>
              <div>
                <Label className="text-xs">Plano</Label>
                <select
                  value={novaForm.plano}
                  onChange={e => setNovaForm(f => ({ ...f, plano: e.target.value }))}
                  className="h-9 text-sm mt-1 w-full rounded-md border border-border bg-background px-3"
                >
                  <option value="basico">Básico</option>
                  <option value="profissional">Profissional</option>
                  <option value="enterprise">Enterprise</option>
                </select>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setNovaOpen(false)} disabled={salvandoEmpresa}>
              Cancelar
            </Button>
            <Button onClick={salvarNovaEmpresa} disabled={salvandoEmpresa}>
              {salvandoEmpresa ? (
                <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Salvando...</>
              ) : (
                'Salvar Empresa'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
