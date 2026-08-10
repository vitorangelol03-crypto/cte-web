'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { MessageCircle, Send, X, Bot, User, Sparkles, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface Mensagem {
  id: string
  role: 'user' | 'assistant'
  content: string
  created_at: string
}

const SUGESTOES = [
  'Por que meu ultimo CT-e deu erro?',
  'Quantos CT-es emiti esse mes?',
  'Como cancelo um CT-e?',
  'Explica o CST 51',
]

export function ChatIA() {
  const [aberto, setAberto] = useState(false)
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [input, setInput] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [conversaId, setConversaId] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [mensagens, scrollToBottom])

  useEffect(() => {
    if (aberto && inputRef.current) {
      inputRef.current.focus()
    }
  }, [aberto])

  async function enviarMensagem(texto?: string) {
    const msg = (texto || input).trim()
    if (!msg || carregando) return

    setInput('')
    setErro(null)

    const userMsg: Mensagem = {
      id: crypto.randomUUID(),
      role: 'user',
      content: msg,
      created_at: new Date().toISOString(),
    }
    setMensagens(prev => [...prev, userMsg])
    setCarregando(true)

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensagem: msg,
          conversa_id: conversaId,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setErro(data.error || 'Erro ao processar mensagem')
        setCarregando(false)
        return
      }

      if (data.conversa_id && !conversaId) {
        setConversaId(data.conversa_id)
      }

      // Simular streaming palavra por palavra
      const palavras = data.resposta.split(' ')
      const assistantMsg: Mensagem = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: '',
        created_at: new Date().toISOString(),
      }

      setMensagens(prev => [...prev, assistantMsg])

      let textoAcumulado = ''
      for (let i = 0; i < palavras.length; i++) {
        textoAcumulado += (i === 0 ? '' : ' ') + palavras[i]
        const textoAtual = textoAcumulado
        setMensagens(prev =>
          prev.map(m =>
            m.id === assistantMsg.id ? { ...m, content: textoAtual } : m
          )
        )
        await new Promise(r => setTimeout(r, 20))
      }
    } catch (err: any) {
      setErro(err.message || 'Erro de conexao')
    } finally {
      setCarregando(false)
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      enviarMensagem()
    }
  }

  function novaConversa() {
    setMensagens([])
    setConversaId(null)
    setErro(null)
  }

  return (
    <>
      {/* Botao flutuante */}
      {!aberto && (
        <button
          onClick={() => setAberto(true)}
          className="fixed bottom-6 right-6 z-50 h-14 w-14 rounded-full bg-violet-600 text-white shadow-lg hover:bg-violet-700 hover:scale-105 transition-all duration-200 flex items-center justify-center group"
          title="Assistente IA"
        >
          <MessageCircle className="h-6 w-6 group-hover:scale-110 transition-transform" />
          <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-emerald-400 border-2 border-white animate-pulse" />
        </button>
      )}

      {/* Drawer lateral */}
      {aberto && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Overlay */}
          <div
            className="absolute inset-0 bg-black/20 backdrop-blur-sm"
            onClick={() => setAberto(false)}
          />

          {/* Painel */}
          <div className="relative w-full max-w-md h-full bg-background border-l shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b bg-violet-600 text-white">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-white/20 flex items-center justify-center">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm">Assistente CT-e</h3>
                  <p className="text-[10px] text-white/70">Powered by Gemini</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={novaConversa}
                  className="h-8 w-8 rounded-lg hover:bg-white/20 flex items-center justify-center transition-colors"
                  title="Nova conversa"
                >
                  <Sparkles className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setAberto(false)}
                  className="h-8 w-8 rounded-lg hover:bg-white/20 flex items-center justify-center transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Mensagens */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
              {mensagens.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-center px-4">
                  <div className="h-16 w-16 rounded-2xl bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center mb-4">
                    <Bot className="h-8 w-8 text-violet-600 dark:text-violet-400" />
                  </div>
                  <h4 className="font-semibold text-base mb-1">Assistente CT-e Inteligente</h4>
                  <p className="text-sm text-muted-foreground mb-6">
                    Tire duvidas sobre CT-e, ICMS, SEFAZ e mais. Tenho acesso aos dados reais da sua empresa.
                  </p>
                  <div className="w-full space-y-2">
                    <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">Perguntas sugeridas</p>
                    {SUGESTOES.map((s, i) => (
                      <button
                        key={i}
                        onClick={() => enviarMensagem(s)}
                        className="w-full text-left px-3 py-2.5 rounded-xl border bg-card hover:bg-accent hover:border-violet-300 transition-all text-sm"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                mensagens.map(msg => (
                  <div
                    key={msg.id}
                    className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="h-7 w-7 rounded-full bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center shrink-0 mt-1">
                        <Bot className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-violet-600 text-white rounded-br-md'
                          : 'bg-muted rounded-bl-md'
                      }`}
                    >
                      {msg.role === 'assistant' ? (
                        <div className="prose prose-sm dark:prose-invert max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_p]:my-1 [&_ul]:my-1 [&_ol]:my-1 [&_li]:my-0.5 [&_code]:bg-black/10 [&_code]:dark:bg-white/10 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.content}
                          </ReactMarkdown>
                        </div>
                      ) : (
                        msg.content
                      )}
                    </div>
                    {msg.role === 'user' && (
                      <div className="h-7 w-7 rounded-full bg-violet-600 flex items-center justify-center shrink-0 mt-1">
                        <User className="h-4 w-4 text-white" />
                      </div>
                    )}
                  </div>
                ))
              )}

              {carregando && mensagens[mensagens.length - 1]?.role === 'user' && (
                <div className="flex gap-2 justify-start">
                  <div className="h-7 w-7 rounded-full bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center shrink-0">
                    <Bot className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  </div>
                  <div className="bg-muted rounded-2xl rounded-bl-md px-4 py-3">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Pensando...
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Erro */}
            {erro && (
              <div className="mx-4 mb-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-xs">
                {erro}
              </div>
            )}

            {/* Input */}
            <div className="border-t p-3">
              <div className="flex gap-2 items-end">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Pergunte sobre CT-e, ICMS, SEFAZ..."
                  rows={1}
                  className="flex-1 resize-none rounded-xl border bg-muted/50 px-3 py-2.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/20 transition-all max-h-32 field-sizing-content"
                  disabled={carregando}
                />
                <Button
                  onClick={() => enviarMensagem()}
                  disabled={!input.trim() || carregando}
                  size="icon"
                  className="h-10 w-10 rounded-xl bg-violet-600 hover:bg-violet-700 shrink-0"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-[10px] text-muted-foreground mt-1.5 text-center">
                IA pode cometer erros. Verifique informacoes importantes.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
