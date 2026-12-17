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
import { MuseFullConfig, fetchMuseConfig } from '@/lib/muse/museClient'

interface Mensagem {
  id: string
  remetente: 'usuario' | 'bot'
  texto: string
  meta?: string
}

const SUGESTOES = [
  'Lance uma despesa de R$ 120 de mercado',
  'Quais contas e rotinas estão abertas?',
  'Crie um espaço para nossa viagem',
]

export function ChatFlutuante() {
  const { familiaId, usuarioAtual } = useFamilia()
  const [aberto, setAberto] = useState(false)
  const [escopo, setEscopo] = useState<MuseEscopo>('familia')
  const [avatarState, setAvatarState] = useState<MuseAvatarState>('idle')
  const [config, setConfig] = useState<MuseFullConfig | null>(null)
  const [mensagens, setMensagens] = useState<Mensagem[]>([
    {
      id: '1',
      remetente: 'bot',
      texto: 'Olá! Sou o seu Muse Soberano criptografado (AES-256-GCM). Escolha acima entre Pessoal 🔒 ou Família 🏠 e me peça qualquer ação!',
    },
  ])
  const [input, setInput] = useState('')
  const [carregando, setCarregando] = useState(false)
  const finalMensagensRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetchMuseConfig(familiaId, usuarioAtual?.id || null)
      .then(setConfig)
      .catch(() => {})
  }, [familiaId, usuarioAtual?.id, aberto])

  useEffect(() => {
    if (aberto) {
      finalMensagensRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [mensagens, aberto])

  const avatarCfg =
    escopo === 'pessoal' ? config?.avatar_muse_pessoal : config?.avatar_config
  const nomeMuse =
    escopo === 'pessoal'
      ? config?.nome_muse_pessoal || 'Meu Muse'
      : config?.nome_agente || 'Muse Familiar'

  const enviarPergunta = async (perguntaTexto: string) => {
    if (!perguntaTexto.trim() || carregando) return

    setMensagens((prev) => [
      ...prev,
      { id: Math.random().toString(), remetente: 'usuario', texto: perguntaTexto },
    ])
    setInput('')
    setCarregando(true)
    setAvatarState('thinking')

    try {
      const response = await fetch('/api/muse/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensagem: perguntaTexto,
          familia_id: familiaId,
          usuario_id: usuarioAtual?.id || null,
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
      setMensagens((prev) => [
        ...prev,
        {
          id: Math.random().toString(),
          remetente: 'bot',
          texto: data.resposta || 'Ação processada com sucesso.',
          meta: `🛡️ AES-256-GCM • ${data.modo_ia_utilizado || 'Soberano'}`,
        },
      ])
      setAvatarState('celebrating')
      setTimeout(() => setAvatarState('idle'), 1500)
    } catch {
      setMensagens((prev) => [
        ...prev,
        {
          id: Math.random().toString(),
          remetente: 'bot',
          texto: '⚠️ Não consegui contatar o enclave do Muse agora. Abra a Central Muse para verificar.',
        },
      ])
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
        aria-label="Abrir Muse Soberano"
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
                  {escopo === 'pessoal' ? '🔒 Enclave Pessoal' : '🏠 Enclave Família'} • AES-256-GCM
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Link
                href="/muse"
                onClick={() => setAberto(false)}
                style={{ fontSize: '0.72rem', color: '#fff', textDecoration: 'underline' }}
              >
                Hub ↗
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
              backgroundColor: 'var(--bg-hover)',
              borderBottom: '1px solid var(--borda)',
            }}
          >
            <button
              type="button"
              onClick={() => setEscopo('pessoal')}
              style={{
                flex: 1,
                padding: '5px 8px',
                borderRadius: '999px',
                border: 'none',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: escopo === 'pessoal' ? '#6366f1' : 'transparent',
                color: escopo === 'pessoal' ? '#fff' : 'var(--texto-principal)',
              }}
            >
              👤 Pessoal 🔒
            </button>
            <button
              type="button"
              onClick={() => setEscopo('familia')}
              style={{
                flex: 1,
                padding: '5px 8px',
                borderRadius: '999px',
                border: 'none',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: escopo === 'familia' ? '#10b981' : 'transparent',
                color: escopo === 'familia' ? '#fff' : 'var(--texto-principal)',
              }}
            >
              🏠 Família
            </button>
          </div>

          <div className={styles.mensagensArea}>
            {mensagens.map((m) => (
              <div
                key={m.id}
                className={`${styles.mensagem} ${
                  m.remetente === 'usuario'
                    ? styles.mensagemUsuario
                    : styles.mensagemBot
                }`}
              >
                <div>{m.texto}</div>
                {m.meta && (
                  <div style={{ fontSize: '0.66rem', opacity: 0.78, marginTop: '4px' }}>
                    {m.meta}
                  </div>
                )}
              </div>
            ))}

            {carregando && (
              <div className={`${styles.mensagem} ${styles.mensagemBot}`}>
                <em>Processando no Enclave Criptografado... 🛡️</em>
              </div>
            )}

            {mensagens.length === 1 && !carregando && (
              <div className={styles.sugestoesArea}>
                {SUGESTOES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={styles.chipSugestao}
                    onClick={() => enviarPergunta(s)}
                  >
                    {s}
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
                  ? 'Fale em segredo com seu Muse...'
                  : 'Peça uma ação ao Muse da Casa...'
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={carregando}
            />
            <button
              type="submit"
              className={styles.btnEnviar}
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
