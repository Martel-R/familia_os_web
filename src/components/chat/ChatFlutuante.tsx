'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import styles from './chat.module.css'
import { useFamilia } from '@/lib/tenant/FamiliaContext'
import {
  MuseAvatar,
  MuseAvatarState,
  MuseEscopo,
} from '@/components/muse/MuseAvatar'
import { MuseFullConfig, MuseMensagem, fetchMuseConfig } from '@/lib/muse/museClient'

const SUGESTOES = [
  { rotulo: '💡 Apagar a luz', texto: 'Apagar a luz' },
  { rotulo: '🏠 Como está a casa?', texto: 'Como está a casa?' },
  { rotulo: '💰 Resumo de gastos', texto: 'Resumo de gastos' },
  { rotulo: '🛒 Lista de compras', texto: 'Lista de compras' },
]

function buildChatStorageKey(familiaId: string, escopo: MuseEscopo, usuarioKey: string): string {
  return `familia_os_ev_chat_v2:${familiaId}:${escopo}:${usuarioKey}`
}

function gravarChatStorage(
  storageKey: string,
  novasMensagens: MuseMensagem[],
  novoInput: string
): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        mensagens: novasMensagens.slice(-120),
        input: novoInput,
        updatedAt: Date.now(),
      })
    )
  } catch {}
}

function criarMensagemLocal(
  prefixo: 'u' | 'a' | 'err',
  papel: 'user' | 'assistant',
  conteudo: string,
  escopo: MuseEscopo
): MuseMensagem {
  return {
    id: `${prefixo}-${Date.now()}`,
    papel,
    conteudo,
    escopo,
    superficie: 'web',
    criado_em: new Date().toISOString(),
  }
}

export function ChatFlutuante() {
  const { familiaId, usuarioAtual } = useFamilia()
  const usuarioId = usuarioAtual?.id || null
  const usuarioKey = usuarioId || 'anon'
  const [aberto, setAberto] = useState(false)
  const [escopo, setEscopo] = useState<MuseEscopo>('familia')
  const [avatarState, setAvatarState] = useState<MuseAvatarState>('idle')
  const [config, setConfig] = useState<MuseFullConfig | null>(null)
  const [mensagens, setMensagens] = useState<MuseMensagem[]>([])
  const [input, setInput] = useState('')
  const [carregando, setCarregando] = useState(false)
  const finalMensagensRef = useRef<HTMLDivElement>(null)
  const hydratedKeyRef = useRef<string | null>(null)

  const storageKey = buildChatStorageKey(familiaId, escopo, usuarioKey)

  useEffect(() => {
    fetchMuseConfig(familiaId, usuarioId)
      .then(setConfig)
      .catch(() => {})
  }, [familiaId, usuarioId, aberto])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (raw) {
        const parsed = JSON.parse(raw) as { mensagens?: MuseMensagem[]; input?: string }
        setMensagens(Array.isArray(parsed.mensagens) ? parsed.mensagens : [])
        setInput(typeof parsed.input === 'string' ? parsed.input : '')
      } else {
        setMensagens([])
        setInput('')
      }
      hydratedKeyRef.current = storageKey
    } catch {}
  }, [storageKey, aberto])

  const persistirLocal = (novasMensagens: MuseMensagem[], novoInput: string) => {
    gravarChatStorage(storageKey, novasMensagens, novoInput)
  }

  useEffect(() => {
    if (aberto) {
      finalMensagensRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [mensagens, aberto])

  const avatarCfg =
    escopo === 'pessoal' ? config?.avatar_muse_pessoal : config?.avatar_config
  const nomeMuse =
    escopo === 'pessoal'
      ? config?.nome_muse_pessoal || 'Ev'
      : config?.nome_agente || 'Ev'

  const enviarPergunta = async (perguntaTexto: string) => {
    const limpa = perguntaTexto.trim()
    if (!limpa || carregando) return
    if (escopo === 'pessoal' && !usuarioId) {
      alert('Entre com o seu perfil da família para conversar no espaço pessoal.')
      return
    }

    const msgUser = criarMensagemLocal('u', 'user', limpa, escopo)

    setMensagens((prev) => {
      const next = [...prev, msgUser]
      persistirLocal(next, '')
      return next
    })
    setInput('')
    setCarregando(true)
    setAvatarState('thinking')

    try {
      const response = await fetch('/api/muse/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensagem: limpa,
          familia_id: familiaId,
          usuario_id: usuarioId,
          usuario_nome: usuarioAtual?.nome || 'Membro',
          usuario_perfil: usuarioAtual?.perfil || 'pai_admin',
          escopo,
          superficie: 'web',
        }),
      })

      if (!response.ok) {
        throw new Error(`Serviço indisponível (${response.status})`)
      }

      const data = await response.json()
      const msgBot = criarMensagemLocal(
        'a',
        'assistant',
        data.resposta || 'Prontinho! Ação concluída.',
        escopo
      )

      setMensagens((prev) => {
        const next = [...prev, msgBot]
        persistirLocal(next, '')
        return next
      })
      setAvatarState('celebrating')
      setTimeout(() => setAvatarState('idle'), 1500)
    } catch {
      setMensagens((prev) => {
        const next: MuseMensagem[] = [
          ...prev,
          criarMensagemLocal(
            'err',
            'assistant',
            'Não consegui responder agora. Tente novamente em instantes.',
            escopo
          ),
        ]
        persistirLocal(next, '')
        return next
      })
      setAvatarState('idle')
    } finally {
      setCarregando(false)
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    enviarPergunta(input)
  }

  return (
    <>
      <button
        type="button"
        className={styles.botaoFlutuante}
        onClick={() => setAberto(!aberto)}
        aria-label="Conversar com a Ev"
        title="Conversar com a Ev"
        style={{ padding: 0, overflow: 'hidden' }}
      >
        {aberto ? (
          '✕'
        ) : (
          <MuseAvatar config={avatarCfg} state={avatarState} size={46} escopo={escopo} />
        )}
      </button>

      {aberto && (
        <div className={styles.janelaChat}>
          <div className={styles.cabecalho}>
            <div className={styles.tituloArea}>
              <MuseAvatar config={avatarCfg} state={avatarState} size={42} escopo={escopo} />
              <div>
                <div className={styles.titulo}>{nomeMuse}</div>
                <div className={styles.subtitulo}>
                  {escopo === 'pessoal' ? '🔒 Espaço Pessoal' : '🏠 Assistente da Casa'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Link
                href="/muse"
                onClick={() => setAberto(false)}
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: '#047857',
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  padding: '4px 10px',
                  borderRadius: '9999px',
                  textDecoration: 'none',
                }}
              >
                Abrir tela ↗
              </Link>
              <button
                type="button"
                className={styles.btnFechar}
                onClick={() => setAberto(false)}
              >
                ✕
              </button>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              gap: '4px',
              padding: '6px 10px',
              backgroundColor: '#f8fafc',
              borderBottom: '1px solid #e2e8f0',
            }}
          >
            <button
              type="button"
              onClick={() => setEscopo('familia')}
              style={{
                flex: 1,
                padding: '6px 8px',
                borderRadius: '999px',
                border: 'none',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: escopo === 'familia' ? '#059669' : 'transparent',
                color: escopo === 'familia' ? '#ffffff' : '#475569',
              }}
            >
              🏠 Casa &amp; Família
            </button>
            <button
              type="button"
              onClick={() => setEscopo('pessoal')}
              style={{
                flex: 1,
                padding: '6px 8px',
                borderRadius: '999px',
                border: 'none',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: escopo === 'pessoal' ? '#4f46e5' : 'transparent',
                color: escopo === 'pessoal' ? '#ffffff' : '#475569',
              }}
            >
              👤 Pessoal 🔒
            </button>
          </div>

          <div className={styles.mensagensArea}>
            {mensagens.length === 0 && (
              <div className={`${styles.mensagem} ${styles.mensagemBot}`}>
                👋 Oi! Eu sou a <strong>{nomeMuse}</strong>. Posso ajudar com as luzes, gastos, compras ou agenda da casa!
              </div>
            )}

            {mensagens.map((m) => (
              <div
                key={m.id}
                className={`${styles.mensagem} ${
                  m.papel === 'user'
                    ? styles.mensagemUsuario
                    : styles.mensagemBot
                }`}
                style={
                  m.papel === 'user'
                    ? {
                        backgroundColor: escopo === 'pessoal' ? '#4f46e5' : '#059669',
                      }
                    : undefined
                }
              >
                <div>{m.conteudo}</div>
              </div>
            ))}

            {carregando && (
              <div className={`${styles.mensagem} ${styles.mensagemBot}`}>
                <span style={{ color: '#475569' }}>✨ {nomeMuse} está respondendo...</span>
              </div>
            )}

            {mensagens.length === 0 && !carregando && (
              <div className={styles.sugestoesArea}>
                {SUGESTOES.map((s) => (
                  <button
                    key={s.rotulo}
                    type="button"
                    className={styles.chipSugestao}
                    onClick={() => enviarPergunta(s.texto)}
                  >
                    {s.rotulo}
                  </button>
                ))}
              </div>
            )}

            <div ref={finalMensagensRef} />
          </div>

          <form onSubmit={handleSubmit} className={styles.formulario}>
            <input
              type="text"
              className={styles.inputChat}
              placeholder={
                escopo === 'pessoal'
                  ? `Mensagem particular para ${nomeMuse}...`
                  : `Peça algo para ${nomeMuse}...`
              }
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                if (hydratedKeyRef.current === storageKey) {
                  persistirLocal(mensagens, e.target.value)
                }
              }}
              disabled={carregando}
            />
            <button
              type="submit"
              className={styles.btnEnviar}
              style={{
                backgroundColor: escopo === 'pessoal' ? '#4f46e5' : '#059669',
                borderRadius: '9999px',
              }}
              disabled={carregando || !input.trim()}
            >
              ➤
            </button>
          </form>
        </div>
      )}
    </>
  )
}
