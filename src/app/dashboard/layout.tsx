'use client'

import { useState, useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useUser } from '@/hooks/use-user'
import { NotificacaoBell } from '@/components/NotificacaoBell'
import { ChatIA } from '@/components/ChatIA'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import {
  LayoutDashboard,
  Upload,
  FileText,
  Settings,
  Building2,
  LogOut,
  Truck,
  Package,
  Menu,
  X,
  ChevronRight,
  User,
  BadgeDollarSign,
} from 'lucide-react'

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Processar Arquivos', href: '/dashboard/processar', icon: Upload },
  { name: 'Last Mile', href: '/dashboard/last-mile', icon: Package, badgeKey: 'entregas_pendentes' },
  { name: 'Documentos', href: '/dashboard/documentos', icon: FileText },
  { name: 'Consultor Fiscal', href: '/dashboard/consultor-fiscal', icon: BadgeDollarSign, badgeKey: 'oportunidades' },
  { name: 'CT-es', href: '/dashboard/ctes', icon: FileText },
  { name: 'Configuracoes', href: '/dashboard/configuracoes', icon: Settings },
]

const pageTitle: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/dashboard/processar': 'Processar Arquivos',
  '/dashboard/last-mile': 'Last Mile',
  '/dashboard/documentos': 'Documentos Fiscais',
  '/dashboard/consultor-fiscal': 'Consultor Fiscal',
  '/dashboard/ctes': 'Conhecimentos de Transporte',
  '/dashboard/configuracoes': 'Configuracoes',
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { profile, loading } = useUser()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [oportunidadesPendentes, setOportunidadesPendentes] = useState(0)
  const [entregasPendentes, setEntregasPendentes] = useState(0)
  const supabase = createClient()

  useEffect(() => {
    let alive = true
    async function loadBadges() {
      if (!profile) return
      const { data: u } = await supabase.from('usuarios').select('empresa_id').eq('id', profile.id).single()
      if (!u?.empresa_id) return
      const [opRes, entregasRes] = await Promise.all([
        supabase
          .from('oportunidades_fiscais')
          .select('id', { count: 'exact', head: true })
          .eq('empresa_id', u.empresa_id)
          .eq('status', 'pendente'),
        supabase
          .from('entregas')
          // estimated: 'exact' estoura statement_timeout em empresas com 100k+ entregas
          .select('id', { count: 'estimated', head: true })
          .eq('empresa_id', u.empresa_id)
          .eq('status', 'pendente'),
      ])
      if (!alive) return
      if (opRes.count !== null) setOportunidadesPendentes(opRes.count || 0)
      if (entregasRes.count !== null) setEntregasPendentes(entregasRes.count || 0)
    }
    loadBadges()
    const interval = window.setInterval(loadBadges, 30000)
    return () => { alive = false; window.clearInterval(interval) }
  }, [profile, supabase, pathname])

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const title = pageTitle[pathname] || 'Dashboard'

  function getInitials(name: string) {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-sidebar text-sidebar-foreground transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0 flex flex-col ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Logo */}
        <div className="h-16 flex items-center gap-3 px-6 shrink-0">
          <div className="h-9 w-9 rounded-lg bg-sidebar-primary flex items-center justify-center">
            <Truck className="h-5 w-5 text-sidebar-primary-foreground" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight">CT-e Inteligente</h1>
            <p className="text-[10px] text-sidebar-foreground/40 uppercase tracking-widest">Sistema de Transporte</p>
          </div>
          <button
            className="ml-auto lg:hidden text-sidebar-foreground/60 hover:text-sidebar-foreground"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <Separator className="bg-sidebar-border" />

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <p className="px-3 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/30 mb-3">
            Menu Principal
          </p>
          {navigation.map((item) => {
            const isActive = pathname === item.href
            const badgeCount =
              item.badgeKey === 'oportunidades' ? oportunidadesPendentes :
              item.badgeKey === 'entregas_pendentes' ? entregasPendentes : 0
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 group ${
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-sm'
                    : 'text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50'
                }`}
              >
                <item.icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? 'text-sidebar-primary' : ''}`} />
                <span className="flex-1">{item.name}</span>
                {badgeCount > 0 && (
                  <span className="min-w-[20px] px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold text-center">
                    {badgeCount}
                  </span>
                )}
                {isActive && <ChevronRight className="h-3.5 w-3.5 ml-auto text-sidebar-primary" />}
              </Link>
            )
          })}

          {profile?.role === 'super_admin' && (
            <>
              <Separator className="bg-sidebar-border my-4" />
              <p className="px-3 text-[10px] font-semibold uppercase tracking-widest text-sidebar-foreground/30 mb-3">
                Administracao
              </p>
              <Link
                href="/admin/empresas"
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  pathname === '/admin/empresas'
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-sm'
                    : 'text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/50'
                }`}
              >
                <Building2 className={`h-[18px] w-[18px] shrink-0 ${pathname === '/admin/empresas' ? 'text-sidebar-primary' : ''}`} />
                Painel Admin
                {pathname === '/admin/empresas' && <ChevronRight className="h-3.5 w-3.5 ml-auto text-sidebar-primary" />}
              </Link>
            </>
          )}
        </nav>

        {/* User section */}
        <div className="p-3 shrink-0">
          <div className="rounded-xl bg-sidebar-accent/50 p-3">
            <div className="flex items-center gap-3">
              <Avatar className="h-9 w-9 bg-sidebar-primary/20 border border-sidebar-border">
                <AvatarFallback className="bg-sidebar-primary text-sidebar-primary-foreground text-xs font-bold">
                  {profile ? getInitials(profile.nome) : '?'}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{profile?.nome || 'Carregando...'}</p>
                <p className="text-[10px] text-sidebar-foreground/40 truncate">
                  {profile?.empresa_nome || profile?.role?.replace('_', ' ')}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="w-full mt-2 h-8 text-xs text-sidebar-foreground/50 hover:text-red-400 hover:bg-red-500/10"
            >
              <LogOut className="h-3.5 w-3.5 mr-2" />
              Sair do sistema
            </Button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="h-16 shrink-0 flex items-center justify-between px-4 lg:px-8 border-b bg-card/80 backdrop-blur-xl">
          <div className="flex items-center gap-4">
            <button
              className="lg:hidden h-10 w-10 rounded-xl flex items-center justify-center hover:bg-accent transition-colors"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-lg font-bold tracking-tight">{title}</h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <NotificacaoBell />
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" className="h-10 gap-2 px-2 rounded-xl hover:bg-accent" />}
              >
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                    {profile ? getInitials(profile.nome) : '?'}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden md:inline text-sm font-medium">{profile?.nome?.split(' ')[0]}</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 rounded-xl">
                <div className="px-2 py-2">
                  <p className="text-sm font-semibold">{profile?.nome}</p>
                  <p className="text-xs text-muted-foreground">{profile?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="rounded-lg cursor-pointer">
                  <User className="h-4 w-4 mr-2" />
                  Meu Perfil
                </DropdownMenuItem>
                <DropdownMenuItem className="rounded-lg cursor-pointer">
                  <Settings className="h-4 w-4 mr-2" />
                  Configuracoes
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="rounded-lg cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50"
                >
                  <LogOut className="h-4 w-4 mr-2" />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-8">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="h-8 w-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Chat IA Assistente */}
      <ChatIA />
    </div>
  )
}
