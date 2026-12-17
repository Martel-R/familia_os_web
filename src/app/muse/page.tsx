'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useFamilia } from '@/lib/tenant/FamiliaContext'
import { useVault } from '@/lib/crypto/VaultContext'
import {
  MuseAvatar,
  MuseAvatarState,
  MuseEscopo,
  normalizeAvatarConfig,
} from '@/components/muse/MuseAvatar'
import { MuseAvatarCustomizer } from '@/components/muse/MuseAvatarCustomizer'
import {
  MusePrivacyPanel,
  MuseSpacesPanel,
} from '@/components/muse/MuseSpacesAndPrivacy'
import {
  MuseAprovacao,
  MuseAuditVerification,
  MuseEspaco,
  MuseFullConfig,
  MuseMemoria,
  MuseMensagem,
  MuseMissao,
  fetchMuseConfig,
} from '@/lib/muse/museClient'

type MuseTab = 'conversa' | 'aprovacoes' | 'missoes' | 'espacos' | 'avatar' | 'privacidade'

export default function MusePage() {
  const { familiaId, familia, usuarioAtual } = useFamilia()
  const { isUnlocked } = useVault()
  const usuarioId = usuarioAtual?.id || null
  const usuarioNome = usuarioAtual?.nome || 'Membro da Família'
  const usuarioPerfil = usuarioAtual?.perfil || 'pai_admin'

  const [escopo, setEscopo] = useState<MuseEscopo>('familia')
  const [aba, setAba] = useState<MuseTab>('conversa')
  const [avatarState, setAvatarState] = useState<MuseAvatarState>('idle')
  const [config, setConfig] = useState<MuseFullConfig | null>(null)
  const [mensagens, setMensagens] = useState<MuseMensagem[]>([])
  const [aprovacoes, setAprovacoes] = useState<MuseAprovacao[]>([])
  const [missoes, setMissoes] = useState<MuseMissao[]>([])
  const [espacos, setEspacos] = useState<MuseEspaco[]>([])
  const [memorias, setMemorias] = useState<MuseMemoria[]>([])
  const [auditoria, setAuditoria] = useState<MuseAuditVerification | null>(null)

  const [input, setInput] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [modoVozAuto, setModoVozAuto] = useState(true)
  const [gravandoAudio, setGravandoAudio] = useState(false)
  const [falandoVoz, setFalandoVoz] = useState(false)
  const [missaoObjetivo, setMissaoObjetivo] = useState('')
  const [criandoMissao, setCriandoMissao] = useState(false)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const chatEndRef = useRef<HTMLDivElement>(null)

  const carregarOverview = useCallback(async () => {
    try {
      const cfg = await fetchMuseConfig(familiaId, usuarioId)
      setConfig(cfg)

      const qs = new URLSearchParams({
        familia_id: familiaId,
        escopo,
      })
      if (usuarioId) qs.set('usuario_id', usuarioId)

      const res = await fetch(`/api/muse/overview?${qs.toString()}`, {
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        setAprovacoes(Array.isArray(data.aprovacoes_pendentes) ? data.aprovacoes_pendentes : [])
        setMissoes(Array.isArray(data.missoes) ? data.missoes : [])
        setEspacos(Array.isArray(data.espacos) ? data.espacos : [])
        setMemorias(Array.isArray(data.memorias) ? data.memorias : [])
        setMensagens(Array.isArray(data.conversas_recentes) ? data.conversas_recentes : [])
        if (data.auditoria) {
          setAuditoria({
            ...data.auditoria,
            verificadoLocalWebCrypto: false,
          })
        }
      }
    } catch {}
  }, [familiaId, usuarioId, escopo])

  useEffect(() => {
    carregarOverview()
  }, [carregarOverview])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [mensagens])

  const avatarAtivo =
    escopo === 'pessoal'
      ? config?.avatar_muse_pessoal
      : config?.avatar_config
  const nomeMuseAtivo =
    escopo === 'pessoal'
      ? config?.nome_muse_pessoal || 'Meu Muse'
      : config?.nome_agente || 'Muse Familiar'
  const vozAtiva =
    escopo === 'pessoal'
      ? config?.voz_muse_pessoal || 'pt-BR-Francisca'
      : config?.voz_preferida || 'pt-BR-Francisca'

  const interromperFala = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setFalandoVoz(false)
    setAvatarState('idle')
  }

  const falarResposta = (texto: string) => {
    if (!modoVozAuto || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return
    }
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(texto)
    utter.lang = 'pt-BR'
    utter.rate = 1.04
    const vozes = window.speechSynthesis.getVoices()
    const vozPt =
      vozes.find((v) => v.lang.toLowerCase().includes('pt-br') && v.name.toLowerCase().includes(vozAtiva.toLowerCase().includes('antonio') ? 'antonio' : 'francisca')) ||
      vozes.find((v) => v.lang.toLowerCase().includes('pt'))
    if (vozPt) utter.voice = vozPt

    utter.onstart = () => {
      setFalandoVoz(true)
      setAvatarState('speaking')
    }
    utter.onend = () => {
      setFalandoVoz(false)
      setAvatarState('idle')
    }
    utter.onerror = () => {
      setFalandoVoz(false)
      setAvatarState('idle')
    }
    window.speechSynthesis.speak(utter)
  }

  const enviarMensagem = async (textoEnvio: string, superficie: 'web' | 'voz' = 'web') => {
    const limpa = textoEnvio.trim()
    if (!limpa || enviando) return
    if (escopo === 'pessoal' && !usuarioId) {
      alert('Faça login com seu membro da família para usar o Meu Muse Pessoal privado.')
      return
    }

    interromperFala()
    const tempUser: MuseMensagem = {
      id: `u-${Date.now()}`,
      papel: 'user',
      conteudo: limpa,
      escopo,
      superficie,
    }
    setMensagens((prev) => [...prev, tempUser])
    setInput('')
    setEnviando(true)
    setAvatarState('thinking')

    try {
      const res = await fetch('/api/muse/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mensagem: limpa,
          familia_id: familiaId,
          usuario_id: usuarioId,
          usuario_nome: usuarioNome,
          usuario_perfil: usuarioPerfil,
          escopo,
          superficie,
          modo_ia: config?.modo_ia_soberana || 'hibrido_blindado',
        }),
      })
      const data = await res.json()
      const respTexto = data.resposta || 'Pronto! Ação processada com criptografia ativa.'

      const msgBot: MuseMensagem = {
        id: `a-${Date.now()}`,
        papel: 'assistant',
        conteudo: respTexto,
        escopo,
        superficie,
        metadados: {
          modo_ia: data.modo_ia_utilizado,
          pii_detectados: data.pii_mascarados,
          enclave: data.criptografado_enclave ? 'AES-256-GCM RAM' : undefined,
        },
      }
      setMensagens((prev) => [...prev, msgBot])

      if (
        (Array.isArray(data.acoes_executadas) && data.acoes_executadas.length > 0) ||
        (Array.isArray(data.aprovacoes_criadas) && data.aprovacoes_criadas.length > 0)
      ) {
        setAvatarState('celebrating')
        await carregarOverview()
      }

      if (superficie === 'voz' || modoVozAuto) {
        falarResposta(respTexto)
      } else {
        setTimeout(() => setAvatarState('idle'), 1800)
      }
    } catch {
      setMensagens((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          papel: 'assistant',
          conteudo: '⚠️ Não foi possível contatar o enclave do Muse agora. Tente novamente em instantes.',
          escopo,
        },
      ])
      setAvatarState('idle')
    } finally {
      setEnviando(false)
    }
  }

  const iniciarOuPararVoz = async () => {
    if (gravandoAudio) {
      mediaRecorderRef.current?.stop()
      setGravandoAudio(false)
      return
    }

    interromperFala()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' })
        setAvatarState('thinking')
        try {
          const fd = new FormData()
          fd.append('file', blob, 'voz.webm')
          const res = await fetch('/api/muse/transcribe', {
            method: 'POST',
            body: fd,
          })
          if (res.ok) {
            const j = await res.json()
            if (j.texto && j.texto.trim()) {
              await enviarMensagem(j.texto, 'voz')
              return
            }
          }
          setAvatarState('idle')
        } catch {
          setAvatarState('idle')
        }
      }
      mediaRecorderRef.current = recorder
      recorder.start()
      setGravandoAudio(true)
      setAvatarState('listening')
    } catch {
      // Fallback para Web Speech API nativa do navegador
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => { lang: string; start: () => void; onresult: (e: { results: { transcript: string }[][] }) => void; onerror: () => void } }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; start: () => void; onresult: (e: { results: { transcript: string }[][] }) => void; onerror: () => void } }).webkitSpeechRecognition
      if (SpeechRec) {
        const rec = new SpeechRec()
        rec.lang = 'pt-BR'
        setAvatarState('listening')
        rec.onresult = (ev) => {
          const txt = ev.results?.[0]?.[0]?.transcript || ''
          if (txt) enviarMensagem(txt, 'voz')
        }
        rec.onerror = () => setAvatarState('idle')
        rec.start()
      } else {
        alert('Permita o acesso ao microfone no navegador para conversar por voz com seu Muse.')
      }
    }
  }

  const decidirAprovacao = async (id: string, decisao: 'aprovar' | 'recusar') => {
    const res = await fetch(`/api/muse/approvals/${id}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        familia_id: familiaId,
        decisao,
        decidido_por: usuarioNome,
        perfil_decisor: usuarioPerfil,
      }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      alert(err.detail || 'Não autorizado para decidir esta aprovação.')
      return
    }
    setAvatarState('celebrating')
    setTimeout(() => setAvatarState('idle'), 2000)
    await carregarOverview()
  }

  const criarMissao = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!missaoObjetivo.trim() || criandoMissao) return
    setCriandoMissao(true)
    try {
      await fetch('/api/muse/missions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familia_id: familiaId,
          usuario_id: usuarioId,
          escopo,
          criado_por_nome: usuarioNome,
          objetivo: missaoObjetivo.trim(),
          tipo_missao: 'plano_acao',
          origem: 'web',
        }),
      })
      setMissaoObjetivo('')
      setTimeout(() => carregarOverview(), 1200)
      await carregarOverview()
    } finally {
      setCriandoMissao(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Cabeçalho com Chave Pessoal 🔒 | Família 🏠 */}
      <div
        className="card"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '16px',
          background:
            escopo === 'pessoal'
              ? 'linear-gradient(135deg, rgba(99,102,241,0.12), rgba(236,72,153,0.08))'
              : 'linear-gradient(135deg, rgba(16,185,129,0.12), rgba(59,130,246,0.08))',
          borderLeft: `5px solid ${escopo === 'pessoal' ? '#6366f1' : '#10b981'}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <MuseAvatar
            config={avatarAtivo}
            state={avatarState}
            size={84}
            escopo={escopo}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.55rem', fontWeight: 800, margin: 0 }}>
                {nomeMuseAtivo}
              </h1>
              <span className="badge badge-success" style={{ fontSize: '0.72rem' }}>
                🛡️ AES-256-GCM {isUnlocked ? '• Cofre E2EE Ativo' : '• Enclave RAM'}
              </span>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--texto-secundario)', marginTop: '4px' }}>
              {escopo === 'pessoal'
                ? `🔒 Espaço Pessoal de ${usuarioNome} — Conversas, memórias e espaços invisíveis para outros membros`
                : `🏠 Cérebro Coletivo de ${familia.nome} — Isolado criptograficamente das famílias de amigos`}
            </p>
          </div>
        </div>

        {/* CHAVE SELETORA PESSOAL / FAMÍLIA */}
        <div
          style={{
            display: 'inline-flex',
            padding: '4px',
            borderRadius: '999px',
            backgroundColor: 'var(--bg-hover)',
            border: '1px solid var(--borda)',
            gap: '4px',
          }}
        >
          <button
            type="button"
            onClick={() => setEscopo('pessoal')}
            style={{
              padding: '8px 16px',
              borderRadius: '999px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.84rem',
              backgroundColor: escopo === 'pessoal' ? '#6366f1' : 'transparent',
              color: escopo === 'pessoal' ? '#fff' : 'var(--texto-principal)',
            }}
          >
            👤 Meu Muse Pessoal 🔒
          </button>
          <button
            type="button"
            onClick={() => setEscopo('familia')}
            style={{
              padding: '8px 16px',
              borderRadius: '999px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.84rem',
              backgroundColor: escopo === 'familia' ? '#10b981' : 'transparent',
              color: escopo === 'familia' ? '#fff' : 'var(--texto-principal)',
            }}
          >
            🏠 Muse da Casa
          </button>
        </div>
      </div>

      {/* Navegação de Abas */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {(
          [
            { id: 'conversa', rotulo: '💬 Conversa & Voz Viva' },
            { id: 'aprovacoes', rotulo: `✅ Aprovações (${aprovacoes.length})` },
            { id: 'missoes', rotulo: `🚀 Missões 2º Plano (${missoes.length})` },
            { id: 'espacos', rotulo: `✨ Espaços (${espacos.length})` },
            { id: 'avatar', rotulo: '🎨 Avatar Bonitinho' },
            { id: 'privacidade', rotulo: '🛡️ Privacidade & Criptografia' },
          ] as { id: MuseTab; rotulo: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setAba(t.id)}
            className={`btn ${aba === t.id ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.83rem' }}
          >
            {t.rotulo}
          </button>
        ))}
      </div>

      {/* ABA 1: CONVERSA & VOZ VIVA */}
      {aba === 'conversa' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) 1fr', gap: '20px' }}>
          {/* Card do Mascote Vivo + Controles de Voz */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '12px' }}>
            <MuseAvatar
              config={avatarAtivo}
              state={avatarState}
              size={170}
              escopo={escopo}
            />
            <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{nomeMuseAtivo}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--texto-secundario)' }}>
              {avatarState === 'listening' && '🎙️ Ouvindo você com atenção...'}
              {avatarState === 'thinking' && '🧠 Processando no Enclave Criptografado...'}
              {avatarState === 'speaking' && '🔊 Falando em Português...'}
              {avatarState === 'celebrating' && '🎉 Ação preparada com sucesso!'}
              {avatarState === 'idle' && 'Pronto para agir por voz ou texto'}
            </div>

            <button
              type="button"
              onClick={iniciarOuPararVoz}
              className="btn btn-primary"
              style={{
                width: '100%',
                backgroundColor: gravandoAudio ? 'var(--cor-perigo)' : undefined,
              }}
            >
              {gravandoAudio ? '⏹️ Enviar Fala Agora' : '🎙️ Falar por Voz (Whisper GPU)'}
            </button>

            {falandoVoz && (
              <button
                type="button"
                onClick={interromperFala}
                className="btn btn-secondary"
                style={{ width: '100%' }}
              >
                ✋ Interromper Resposta
              </button>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={modoVozAuto}
                onChange={(e) => setModoVozAuto(e.target.checked)}
              />
              <span>Responder com voz automaticamente</span>
            </label>

            <button
              type="button"
              onClick={() => setAba('avatar')}
              className="btn btn-secondary"
              style={{ width: '100%', fontSize: '0.78rem' }}
            >
              🎨 Personalizar Meu Avatar
            </button>
          </div>

          {/* Área de Mensagens */}
          <div className="card" style={{ display: 'flex', flexDirection: 'column', minHeight: '460px' }}>
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '420px', paddingRight: '6px' }}>
              {mensagens.length === 0 && (
                <div style={{ padding: '20px', color: 'var(--texto-secundario)', fontSize: '0.88rem' }}>
                  <p style={{ marginBottom: '12px' }}>
                    👋 Olá, <strong>{usuarioNome}</strong>! Eu sou <strong>{nomeMuseAtivo}</strong>. Experimente pedir:
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {[
                      escopo === 'pessoal'
                        ? 'Guarde na minha memória pessoal uma ideia de presente surpresa'
                        : 'Lance uma despesa de R$ 145,00 de supermercado hoje',
                      'Crie um espaço para nossa viagem em família com orçamento de R$ 3.500',
                      'Quais contas e rotinas estão abertas na nossa casa?',
                    ].map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '0.78rem', textAlign: 'left' }}
                        onClick={() => enviarMensagem(sug, 'web')}
                      >
                        ✨ {sug}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mensagens.map((m) => (
                <div
                  key={m.id}
                  style={{
                    alignSelf: m.papel === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '82%',
                    padding: '12px 14px',
                    borderRadius: '14px',
                    backgroundColor:
                      m.papel === 'user'
                        ? escopo === 'pessoal'
                          ? '#6366f1'
                          : 'var(--cor-primaria)'
                        : 'var(--bg-hover)',
                    color: m.papel === 'user' ? '#fff' : 'var(--texto-principal)',
                    fontSize: '0.9rem',
                    lineHeight: 1.45,
                  }}
                >
                  <div>{m.conteudo}</div>
                  {m.papel === 'assistant' && m.metadados && (
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px', fontSize: '0.68rem', opacity: 0.85 }}>
                      <span>🛡️ Enclave AES-256-GCM</span>
                      {m.metadados.modo_ia && <span>• 🧠 {m.metadados.modo_ia}</span>}
                      {typeof m.metadados.pii_detectados === 'number' && m.metadados.pii_detectados > 0 && (
                        <span>• 🕵️ {m.metadados.pii_detectados} PII Mascarados</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                enviarMensagem(input, 'web')
              }}
              style={{ display: 'flex', gap: '10px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--borda)' }}
            >
              <input
                type="text"
                className="input"
                style={{ flex: 1 }}
                placeholder={
                  escopo === 'pessoal'
                    ? `Fale em segredo com ${nomeMuseAtivo}...`
                    : `Peça uma tarefa, conta, rotina ou espaço para ${nomeMuseAtivo}...`
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={enviando}
              />
              <button type="submit" className="btn btn-primary" disabled={enviando || !input.trim()}>
                {enviando ? '...' : 'Enviar ➤'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ABA 2: APROVAÇÕES HUMAN-IN-THE-LOOP */}
      {aba === 'aprovacoes' && (
        <div className="card">
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '6px' }}>
            ✅ Fila de Aprovação Familiar (Human-in-the-Loop)
          </h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--texto-secundario)', marginBottom: '16px' }}>
            Nenhuma ação sensível ou pedido financeiro de filhos é executado sem o seu &quot;Aprovar&quot;.
          </p>
          {aprovacoes.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--texto-secundario)' }}>
              Nenhuma ação aguardando aprovação no momento.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {aprovacoes.map((ap) => (
                <div
                  key={ap.id}
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--raio-md)',
                    backgroundColor: 'var(--bg-hover)',
                    borderLeft: `4px solid ${ap.nivel_risco === 'alto' ? 'var(--cor-perigo)' : 'var(--cor-primaria)'}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>{ap.titulo_acao}</div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--texto-secundario)', marginTop: '4px' }}>
                      {ap.descricao_impacto}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => decidirAprovacao(ap.id, 'aprovar')}
                    >
                      ✅ Aprovar & Executar
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => decidirAprovacao(ap.id, 'recusar')}
                    >
                      ❌ Recusar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: MISSÕES EM 2º PLANO */}
      {aba === 'missoes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <form onSubmit={criarMissao} className="card">
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '8px' }}>
              🚀 Delegar Missão em 2º Plano ({escopo === 'pessoal' ? 'Pessoal 🔒' : 'Família 🏠'})
            </h3>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: '240px' }}
                placeholder="Ex: Monte um plano de economia para nossas contas deste mês..."
                value={missaoObjetivo}
                onChange={(e) => setMissaoObjetivo(e.target.value)}
                required
              />
              <button type="submit" className="btn btn-primary" disabled={criandoMissao}>
                {criandoMissao ? 'Iniciando...' : '🚀 Iniciar Missão'}
              </button>
            </div>
          </form>

          {missoes.map((ms) => (
            <div key={ms.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <strong>{ms.titulo}</strong>
                <span className={`badge ${ms.status === 'concluida' ? 'badge-success' : 'badge-primary'}`}>
                  {ms.status}
                </span>
              </div>
              <p style={{ fontSize: '0.83rem', color: 'var(--texto-secundario)', marginBottom: '10px' }}>
                Objetivo: {ms.objetivo}
              </p>
              {ms.resultado_final && (
                <div style={{ whiteSpace: 'pre-wrap', fontSize: '0.86rem', padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                  {ms.resultado_final}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ABA 4: ESPAÇOS CRIPTOGRAFADOS */}
      {aba === 'espacos' && (
        <MuseSpacesPanel
          familiaId={familiaId}
          usuarioId={usuarioId}
          escopo={escopo}
          espacos={espacos}
          onReload={carregarOverview}
        />
      )}

      {/* ABA 5: CUSTOMIZADOR DE AVATAR BONITINHO */}
      {aba === 'avatar' && config && (
        <div className="card">
          <MuseAvatarCustomizer
            key={escopo}
            escopo={escopo}
            familiaId={familiaId}
            usuarioId={usuarioId}
            usuarioNome={usuarioNome}
            initialAvatarConfig={normalizeAvatarConfig(avatarAtivo, escopo)}
            initialNome={nomeMuseAtivo}
            initialVoz={vozAtiva}
            initialPersonalidade={config.personalidade_agente}
            onSaved={async () => {
              await carregarOverview()
            }}
          />
        </div>
      )}

      {/* ABA 6: PRIVACIDADE, MEMÓRIAS & CRYPTO-SHREDDING */}
      {aba === 'privacidade' && config && (
        <MusePrivacyPanel
          familiaId={familiaId}
          usuarioId={usuarioId}
          escopo={escopo}
          config={config}
          memorias={memorias}
          auditoria={auditoria}
          onReload={carregarOverview}
        />
      )}
    </div>
  )
}
