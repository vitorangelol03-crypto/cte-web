'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent } from '@/components/ui/card'
import { Truck, Eye, EyeOff, ArrowRight, Shield, Zap, BarChart3 } from 'lucide-react'
import { toast } from 'sonner'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const router = useRouter()
  const supabase = createClient()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      toast.error('Erro ao entrar', {
        description: error.message === 'Invalid login credentials'
          ? 'E-mail ou senha incorretos.'
          : error.message,
      })
      setLoading(false)
      return
    }

    toast.success('Login realizado com sucesso!')
    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="min-h-screen flex">
      {/* Left Panel - Branding */}
      <div className="hidden lg:flex lg:w-[55%] relative overflow-hidden bg-gradient-to-br from-[oklch(0.25_0.06_260)] via-[oklch(0.20_0.05_260)] to-[oklch(0.15_0.04_260)]">
        {/* Animated background elements */}
        <div className="absolute inset-0">
          <div className="absolute top-20 left-20 w-72 h-72 rounded-full bg-[oklch(0.40_0.15_260)] opacity-10 blur-3xl animate-pulse" />
          <div className="absolute bottom-32 right-20 w-96 h-96 rounded-full bg-[oklch(0.50_0.20_260)] opacity-8 blur-3xl animate-pulse [animation-delay:1s]" />
          <div className="absolute top-1/2 left-1/3 w-64 h-64 rounded-full bg-[oklch(0.55_0.15_200)] opacity-6 blur-3xl animate-pulse [animation-delay:2s]" />
        </div>

        {/* Grid pattern overlay */}
        <div className="absolute inset-0 opacity-5"
          style={{
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)',
            backgroundSize: '60px 60px'
          }}
        />

        <div className="relative z-10 flex flex-col justify-between p-12 text-white w-full">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-white/10 backdrop-blur-sm flex items-center justify-center border border-white/20">
              <Truck className="h-7 w-7 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">CT-e Inteligente</h1>
              <p className="text-sm text-white/60">Sistema de Transporte</p>
            </div>
          </div>

          {/* Hero content */}
          <div className="space-y-8 max-w-lg">
            <div>
              <h2 className="text-4xl font-bold leading-tight tracking-tight">
                Emissão de CT-e com
                <span className="block text-[oklch(0.75_0.15_260)]">Inteligencia Artificial</span>
              </h2>
              <p className="mt-4 text-lg text-white/70 leading-relaxed">
                Automatize todo o processo de emissão de Conhecimento de Transporte Eletrônico.
                Leitura inteligente de planilhas, geração de XML e envio direto para a SEFAZ.
              </p>
            </div>

            {/* Feature cards */}
            <div className="space-y-3">
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur-sm border border-white/10">
                <div className="h-10 w-10 rounded-lg bg-[oklch(0.55_0.18_260)]/20 flex items-center justify-center shrink-0">
                  <Zap className="h-5 w-5 text-[oklch(0.75_0.15_260)]" />
                </div>
                <div>
                  <p className="font-semibold text-sm">Processamento em Lote</p>
                  <p className="text-xs text-white/50">Upload de planilhas com centenas de registros processados pela IA</p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur-sm border border-white/10">
                <div className="h-10 w-10 rounded-lg bg-[oklch(0.55_0.18_155)]/20 flex items-center justify-center shrink-0">
                  <Shield className="h-5 w-5 text-[oklch(0.70_0.15_155)]" />
                </div>
                <div>
                  <p className="font-semibold text-sm">Assinatura Digital A1</p>
                  <p className="text-xs text-white/50">Certificado digital integrado com assinatura automática</p>
                </div>
              </div>
              <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 backdrop-blur-sm border border-white/10">
                <div className="h-10 w-10 rounded-lg bg-[oklch(0.70_0.15_80)]/20 flex items-center justify-center shrink-0">
                  <BarChart3 className="h-5 w-5 text-[oklch(0.75_0.15_80)]" />
                </div>
                <div>
                  <p className="font-semibold text-sm">Dashboard em Tempo Real</p>
                  <p className="text-xs text-white/50">Acompanhe métricas e status dos documentos instantaneamente</p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <p className="text-xs text-white/30">
            &copy; 2026 CT-e Inteligente. Todos os direitos reservados.
          </p>
        </div>
      </div>

      {/* Right Panel - Login Form */}
      <div className="flex-1 flex items-center justify-center p-6 bg-background">
        <div className="w-full max-w-md space-y-8">
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 justify-center mb-8">
            <div className="h-11 w-11 rounded-xl bg-primary flex items-center justify-center">
              <Truck className="h-6 w-6 text-primary-foreground" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">CT-e Inteligente</h1>
          </div>

          <div className="space-y-2">
            <h2 className="text-3xl font-bold tracking-tight">Bem-vindo de volta</h2>
            <p className="text-muted-foreground">
              Entre com suas credenciais para acessar o sistema
            </p>
          </div>

          <Card className="border-0 shadow-xl shadow-primary/5 bg-card">
            <CardContent className="pt-6">
              <form onSubmit={handleLogin} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm font-medium">
                    E-mail
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="seu@email.com.br"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-12 px-4 bg-muted/50 border-border/60 focus:bg-background transition-colors"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-sm font-medium">
                      Senha
                    </Label>
                    <button type="button" className="text-xs text-primary hover:underline">
                      Esqueceu a senha?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Sua senha"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="h-12 px-4 pr-12 bg-muted/50 border-border/60 focus:bg-background transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 text-base font-semibold bg-primary hover:bg-primary/90 transition-all duration-200 shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/30"
                >
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Entrando...
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      Entrar
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <p className="text-center text-sm text-muted-foreground">
            Ainda não tem conta?{' '}
            <a href="/cadastro" className="text-primary font-semibold hover:underline">
              Cadastre sua empresa
            </a>
          </p>
        </div>
      </div>
    </div>
  )
}
