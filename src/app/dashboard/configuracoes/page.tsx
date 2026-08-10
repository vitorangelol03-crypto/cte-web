'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Settings,
  Upload,
  Shield,
  Server,
  Key,
  CheckCircle2,
  AlertTriangle,
  FileText,
} from 'lucide-react'
import { toast } from 'sonner'

interface TipoDoc {
  id: number
  codigo: string
  nome: string
  descricao: string
  mod_sefaz: string | null
  ativo: boolean
}

interface ConfigTipo {
  tipo_doc: string
  ativo: boolean
  cfop_padrao: string | null
  cst_icms_padrao: string | null
  aliquota_icms: number
  regime_tributario: string
}

export default function ConfiguracoesPage() {
  const [certificadoNome, setCertificadoNome] = useState<string | null>(null)
  const [ambiente, setAmbiente] = useState('homologacao')
  const [tipos, setTipos] = useState<TipoDoc[]>([])
  const [configs, setConfigs] = useState<Record<string, ConfigTipo>>({})
  const [empresaId, setEmpresaId] = useState<string | null>(null)
  const [salvandoTipo, setSalvandoTipo] = useState<string | null>(null)
  const supabase = createClient()

  const carregarConfig = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: usuario } = await supabase
      .from('usuarios')
      .select('empresa_id')
      .eq('id', user.id)
      .single()
    if (!usuario?.empresa_id) return
    setEmpresaId(usuario.empresa_id)

    const { data: tiposData } = await supabase
      .from('tipos_documento')
      .select('*')
      .eq('ativo', true)
      .order('id')
    setTipos((tiposData as TipoDoc[]) || [])

    const { data: cfgData } = await supabase
      .from('config_fiscal_empresa')
      .select('tipo_doc, ativo, cfop_padrao, cst_icms_padrao, aliquota_icms, regime_tributario')
      .eq('empresa_id', usuario.empresa_id)
    const mapa: Record<string, ConfigTipo> = {}
    for (const c of (cfgData as ConfigTipo[]) || []) {
      mapa[c.tipo_doc] = c
    }
    setConfigs(mapa)
  }, [supabase])

  useEffect(() => { carregarConfig() }, [carregarConfig])

  async function toggleTipoDoc(codigo: string) {
    if (!empresaId) return
    setSalvandoTipo(codigo)
    const existente = configs[codigo]
    const novoAtivo = !(existente?.ativo ?? false)
    try {
      if (existente) {
        await supabase
          .from('config_fiscal_empresa')
          .update({ ativo: novoAtivo })
          .eq('empresa_id', empresaId)
          .eq('tipo_doc', codigo)
      } else {
        await supabase.from('config_fiscal_empresa').insert({
          empresa_id: empresaId,
          tipo_doc: codigo,
          ativo: novoAtivo,
          aliquota_icms: 0,
          regime_tributario: 'simples',
        })
      }
      setConfigs(prev => ({
        ...prev,
        [codigo]: {
          tipo_doc: codigo,
          ativo: novoAtivo,
          cfop_padrao: existente?.cfop_padrao ?? null,
          cst_icms_padrao: existente?.cst_icms_padrao ?? null,
          aliquota_icms: existente?.aliquota_icms ?? 0,
          regime_tributario: existente?.regime_tributario ?? 'simples',
        },
      }))
      toast.success(novoAtivo ? `${codigo} habilitado` : `${codigo} desabilitado`)
    } catch (e) {
      toast.error('Erro ao salvar', {
        description: e instanceof Error ? e.message : '',
      })
    } finally {
      setSalvandoTipo(null)
    }
  }

  async function updateConfig(codigo: string, campo: keyof ConfigTipo, valor: string | number) {
    if (!empresaId) return
    setSalvandoTipo(codigo)
    try {
      await supabase
        .from('config_fiscal_empresa')
        .update({ [campo]: valor })
        .eq('empresa_id', empresaId)
        .eq('tipo_doc', codigo)
      setConfigs(prev => ({
        ...prev,
        [codigo]: { ...prev[codigo], [campo]: valor } as ConfigTipo,
      }))
    } finally {
      setSalvandoTipo(null)
    }
  }

  function handleCertificadoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) {
      setCertificadoNome(file.name)
      toast.success('Certificado carregado', {
        description: file.name,
      })
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <Settings className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">Configuracoes</h1>
          <p className="text-sm text-muted-foreground">Gerencie o certificado digital e preferencias</p>
        </div>
      </div>

      {/* Certificado Digital */}
      <Card className="border bg-card">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Shield className="h-5 w-5 text-primary" />
            <div>
              <CardTitle className="text-base">Certificado Digital A1</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Arquivo .pfx para assinatura dos CT-es</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {certificadoNome ? (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-emerald-800">{certificadoNome}</p>
                <p className="text-xs text-emerald-600">Certificado carregado</p>
              </div>
              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 border-emerald-200 text-[10px]">
                Ativo
              </Badge>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-amber-800">Nenhum certificado configurado</p>
                <p className="text-xs text-amber-600">Faca upload do certificado .pfx para habilitar a assinatura</p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-sm font-medium">Arquivo do Certificado (.pfx)</Label>
            <div className="flex gap-2">
              <Input
                type="file"
                accept=".pfx,.p12"
                onChange={handleCertificadoUpload}
                className="flex-1"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-medium">Senha do Certificado</Label>
            <Input type="password" placeholder="Senha do certificado .pfx" className="max-w-sm" />
          </div>

          <Button className="shadow-sm">
            <Upload className="h-4 w-4 mr-2" />
            Salvar Certificado
          </Button>
        </CardContent>
      </Card>

      {/* Ambiente SEFAZ */}
      <Card className="border bg-card">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Server className="h-5 w-5 text-primary" />
            <div>
              <CardTitle className="text-base">Ambiente SEFAZ</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Configure o ambiente de envio dos CT-es</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium">Ambiente</Label>
            <Select value={ambiente} onValueChange={(v) => v && setAmbiente(v)}>
              <SelectTrigger className="max-w-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="homologacao">Homologacao (Testes)</SelectItem>
                <SelectItem value="producao">Producao</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {ambiente === 'homologacao'
                ? 'CT-es serao enviados para o ambiente de testes da SEFAZ'
                : 'CT-es serao enviados para producao — documentos fiscais validos'}
            </p>
          </div>

          <Button className="shadow-sm">Salvar Configuracoes</Button>
        </CardContent>
      </Card>

      {/* API Key */}
      <Card className="border bg-card">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Key className="h-5 w-5 text-primary" />
            <div>
              <CardTitle className="text-base">Chave da API</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Para integracoes externas</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <Input
              readOnly
              value="cte_live_••••••••••••••••••••"
              className="font-mono text-sm max-w-md bg-muted/30"
            />
            <Button variant="outline" size="sm" onClick={() => {
              toast.success('Chave copiada!')
            }}>
              Copiar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Tipos de Documentos Habilitados */}
      <Card className="border bg-card">
        <CardHeader>
          <div className="flex items-center gap-3">
            <FileText className="h-5 w-5 text-primary" />
            <div>
              <CardTitle className="text-base">Tipos de Documentos Habilitados</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Habilite os tipos de documento fiscal que sua empresa emite e configure os padrões
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {tipos.length === 0 && (
            <p className="text-sm text-muted-foreground py-4">Carregando tipos...</p>
          )}
          {tipos.map(t => {
            const cfg = configs[t.codigo]
            const ativo = cfg?.ativo ?? false
            return (
              <div
                key={t.id}
                className={`rounded-xl border p-4 transition-all ${
                  ativo ? 'border-primary bg-primary/5' : 'border-border'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold">{t.nome}</h3>
                      {t.mod_sefaz && (
                        <Badge variant="outline" className="text-[10px]">mod {t.mod_sefaz}</Badge>
                      )}
                      {ativo && (
                        <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 text-[10px]">
                          Habilitado
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{t.descricao}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={ativo ? 'outline' : 'default'}
                    onClick={() => toggleTipoDoc(t.codigo)}
                    disabled={salvandoTipo === t.codigo}
                  >
                    {salvandoTipo === t.codigo ? '...' : ativo ? 'Desabilitar' : 'Habilitar'}
                  </Button>
                </div>
                {ativo && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4 pt-4 border-t">
                    <div>
                      <Label className="text-xs">CFOP padrão</Label>
                      <Input
                        value={cfg?.cfop_padrao || ''}
                        onChange={e => updateConfig(t.codigo, 'cfop_padrao', e.target.value)}
                        placeholder="ex: 5351"
                        className="h-9 text-sm mt-1"
                        maxLength={4}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">CST ICMS</Label>
                      <Input
                        value={cfg?.cst_icms_padrao || ''}
                        onChange={e => updateConfig(t.codigo, 'cst_icms_padrao', e.target.value)}
                        placeholder="ex: 51"
                        className="h-9 text-sm mt-1"
                        maxLength={3}
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Alíquota ICMS (%)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={cfg?.aliquota_icms ?? 0}
                        onChange={e => updateConfig(t.codigo, 'aliquota_icms', parseFloat(e.target.value) || 0)}
                        className="h-9 text-sm mt-1"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <Label className="text-xs">Regime tributário</Label>
                      <Select
                        value={cfg?.regime_tributario || 'simples'}
                        onValueChange={v => v && updateConfig(t.codigo, 'regime_tributario', v)}
                      >
                        <SelectTrigger className="h-9 text-sm mt-1 max-w-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="simples">Simples Nacional</SelectItem>
                          <SelectItem value="lucro_presumido">Lucro Presumido</SelectItem>
                          <SelectItem value="lucro_real">Lucro Real</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
