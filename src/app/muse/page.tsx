'use client'

import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react'
import { useFamilia } from '@/lib/tenant/FamiliaContext'
import { useVault } from '@/lib/crypto/VaultContext'
import styles from '@/components/muse/muse.module.css'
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

const ABAS_VALIDAS: MuseTab[] = [
  'conversa',
  'aprovacoes',
  'missoes',
  'espacos',
  'avatar',
  'privacidade',
]

const SUGESTOES_RAPIDAS: { rotulo: string; texto: string }[] = [
  { rotulo: '💡 Apagar a luz', texto: 'Apagar a luz' },
  { rotulo: '🏠 Como está a casa?', texto: 'Como está a casa?' },
  { rotulo: '💰 Resumo de gastos', texto: 'Resumo de gastos' },
  { rotulo: '🛒 Lista de compras', texto: 'Lista de compras' },
  { rotulo: '📅 Agenda de hoje', texto: 'Agenda de hoje' },
]

function buildChatStorageKey(familiaId: string, escopo: MuseEscopo, usuarioKey: string): string {
  return `familia_os_ev_chat_v2:${familiaId}:${escopo}:${usuarioKey}`
}

function buildNavStorageKey(familiaId: string, usuarioKey: string): string {
  return `familia_os_ev_nav_v2:${familiaId}:${usuarioKey}`
}

function buildLastSessionKey(familiaId: string): string {
  return `familia_os_ev_last_v2:${familiaId}`
}

interface StoredChatPayload {
  mensagens: MuseMensagem[]
  input: string
  updatedAt: number
}

function lerChatLocal(storageKey: string): StoredChatPayload | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredChatPayload>
    return {
      mensagens: Array.isArray(parsed.mensagens) ? parsed.mensagens : [],
      input: typeof parsed.input === 'string' ? parsed.input : '',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    }
  } catch {
    return null
  }
}

function salvarChatLocal(storageKey: string, mensagens: MuseMensagem[], input: string): void {
  if (typeof window === 'undefined') return
  try {
    const payload: StoredChatPayload = {
      mensagens: mensagens.slice(-120),
      input,
      updatedAt: Date.now(),
    }
    window.localStorage.setItem(storageKey, JSON.stringify(payload))
  } catch {}
}

function mesclarMensagensSeguro(
  locais: MuseMensagem[],
  remotas: MuseMensagem[],
  escopoAtual: MuseEscopo
): MuseMensagem[] {
  const remotasLimpas = Array.isArray(remotas)
    ? remotas.filter(
        (m) =>
          m &&
          typeof m.conteudo === 'string' &&
          m.conteudo.trim().length > 0 &&
          (!m.escopo || m.escopo === escopoAtual)
      )
    : []

  if (remotasLimpas.length === 0) {
    return locais
  }
  if (locais.length === 0) {
    return remotasLimpas
  }

  const idsExistentes = new Set(locais.map((m) => m.id))
  const contagemLocal = new Map<string, number>()
  const assinaturasLocais = new Set<string>()

  for (const m of locais) {
    const base = `${m.papel}::${m.conteudo.trim()}`
    const ordem = (contagemLocal.get(base) || 0) + 1
    contagemLocal.set(base, ordem)
    assinaturasLocais.add(`${base}#${ordem}`)
  }

  const contagemRemota = new Map<string, number>()
  const novasDoServidor: MuseMensagem[] = []

  for (const r of remotasLimpas) {
    const base = `${r.papel}::${r.conteudo.trim()}`
    const ordem = (contagemRemota.get(base) || 0) + 1
    contagemRemota.set(base, ordem)
    const assinatura = `${base}#${ordem}`

    if (!idsExistentes.has(r.id) && !assinaturasLocais.has(assinatura)) {
      novasDoServidor.push(r)
    }
  }

  if (novasDoServidor.length === 0) {
    return locais
  }

  return [...locais, ...novasDoServidor]
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect

export default function MusePage() {
  const { familiaId, familia, usuarioAtual, carregandoTenant } = useFamilia()
  const { isUnlocked } = useVault()
  const usuarioId = usuarioAtual?.id || null
  const usuarioNome = usuarioAtual?.nome || 'Membro da Família'
  const usuarioPerfil = usuarioAtual?.perfil || 'pai_admin'

  const [cachedUserId, setCachedUserId] = useState<string | null>(null)
  const [escopo, setEscopoState] = useState<MuseEscopo>('familia')
  const [aba, setAbaState] = useState<MuseTab>('conversa')
  const [avatarState, setAvatarState] = useState<MuseAvatarState>('idle')
  const [config, setConfig] = useState<MuseFullConfig | null>(null)
  const [mensagens, setMensagens] = useState<MuseMensagem[]>([])
  const [aprovacoes, setAprovacoes] = useState<MuseAprovacao[]>([])
  const [missoes, setMissoes] = useState<MuseMissao[]>([])
  const [espacos, setEspacos] = useState<MuseEspaco[]>([])
  const [memorias, setMemorias] = useState<MuseMemoria[]>([])
  const [auditoria, setAuditoria] = useState<MuseAuditVerification | null>(null)

  const [input, setInputState] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [modoVozAuto, setModoVozAuto] = useState(true)
  const [gravandoAudio, setGravandoAudio] = useState(false)
  const [falandoVoz, setFalandoVoz] = useState(false)
  const [missaoObjetivo, setMissaoObjetivo] = useState('')
  const [criandoMissao, setCriandoMissao] = useState(false)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const chatEndRef = useRef<HTMLDivElement>(null)
  const hydratedChatKeyRef = useRef<string | null>(null)
  const hydratedNavRef = useRef<string | null>(null)

  const usuarioKeyEfetivo =
    usuarioId || (carregandoTenant && cachedUserId ? cachedUserId : 'anon')
  const chatStorageKey = buildChatStorageKey(familiaId, escopo, usuarioKeyEfetivo)

  // 1. Hidratação instantânea (0ms antes do paint) de escopo, aba e último usuário da família
  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const lastRaw = window.localStorage.getItem(buildLastSessionKey(familiaId))
      let ultimoUser: string | null = null
      if (lastRaw) {
        const lastParsed = JSON.parse(lastRaw) as {
          usuarioId?: string | null
          escopo?: MuseEscopo
          aba?: MuseTab
        }
        if (lastParsed.usuarioId) {
          ultimoUser = lastParsed.usuarioId
          setCachedUserId(lastParsed.usuarioId)
        }
      }

      const navUserKey = usuarioId || ultimoUser || 'anon'
      const navKey = buildNavStorageKey(familiaId, navUserKey)
      if (hydratedNavRef.current === navKey) return

      const navRaw = window.localStorage.getItem(navKey) || lastRaw
      if (navRaw) {
        const parsed = JSON.parse(navRaw) as { escopo?: MuseEscopo; aba?: MuseTab }
        if (parsed.escopo === 'familia' || parsed.escopo === 'pessoal') {
          setEscopoState(parsed.escopo)
        }
        if (parsed.aba && ABAS_VALIDAS.includes(parsed.aba)) {
          setAbaState(parsed.aba)
        }
      }
      hydratedNavRef.current = navKey
    } catch {}
  }, [familiaId, usuarioId])

  // 2. Hidratação instantânea (0ms antes do paint) das mensagens e do rascunho digitado
  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined') return
    if (hydratedChatKeyRef.current === chatStorageKey) return

    let dados = lerChatLocal(chatStorageKey)

    // Se o usuário enviou/digitou algo como 'anon' nos primeiros ms antes do usuarioId resolver, preserva
    if ((!dados || (dados.mensagens.length === 0 && !dados.input)) && usuarioId) {
      const fallbackAnon = lerChatLocal(buildChatStorageKey(familiaId, escopo, 'anon'))
      if (fallbackAnon && (fallbackAnon.mensagens.length > 0 || fallbackAnon.input)) {
        dados = fallbackAnon
        salvarChatLocal(chatStorageKey, fallbackAnon.mensagens, fallbackAnon.input)
      }
    }

    setMensagens(dados?.mensagens || [])
    setInputState(dados?.input || '')
    hydratedChatKeyRef.current = chatStorageKey
  }, [chatStorageKey, familiaId, escopo, usuarioId])

  // 3. Persistência contínua de mensagens e rascunho por familiaId + escopo + (usuarioId || 'anon')
  useEffect(() => {
    if (hydratedChatKeyRef.current !== chatStorageKey) return
    salvarChatLocal(chatStorageKey, mensagens, input)
  }, [chatStorageKey, mensagens, input])

  // 4. Persistência imediata de escopo e aba
  const persistirNavegacao = useCallback(
    (novoEscopo: MuseEscopo, novaAba: MuseTab) => {
      if (typeof window === 'undefined') return
      try {
        const navPayload = JSON.stringify({
          escopo: novoEscopo,
          aba: novaAba,
          usuarioId: usuarioId || cachedUserId || null,
          updatedAt: Date.now(),
        })
        window.localStorage.setItem(buildNavStorageKey(familiaId, usuarioKeyEfetivo), navPayload)
        window.localStorage.setItem(buildLastSessionKey(familiaId), navPayload)
      } catch {}
    },
    [familiaId, usuarioKeyEfetivo, usuarioId, cachedUserId]
  )

  useEffect(() => {
    if (!usuarioId || typeof window === 'undefined') return
    persistirNavegacao(escopo, aba)
  }, [usuarioId, escopo, aba, persistirNavegacao])

  const setEscopo = (novoEscopo: MuseEscopo) => {
    setEscopoState(novoEscopo)
    persistirNavegacao(novoEscopo, aba)
  }

  const setAba = (novaAba: MuseTab) => {
    setAbaState(novaAba)
    persistirNavegacao(escopo, novaAba)
  }

  const setInput = (novoTexto: string) => {
    setInputState(novoTexto)
    if (hydratedChatKeyRef.current === chatStorageKey) {
      salvarChatLocal(chatStorageKey, mensagens, novoTexto)
    }
  }

  const limparConversaLocal = () => {
    if (mensagens.length === 0) return
    if (!confirm('Deseja limpar as mensagens exibidas nesta conversa?')) return
    setMensagens([])
    salvarChatLocal(chatStorageKey, [], input)
  }

  const carregarOverview = useCallback(async () => {
    const chaveAlvo = buildChatStorageKey(
      familiaId,
      escopo,
      usuarioId || (carregandoTenant && cachedUserId ? cachedUserId : 'anon')
    )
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

        const remotas: MuseMensagem[] = Array.isArray(data.conversas_recentes)
          ? data.conversas_recentes
          : []

        if (remotas.length > 0) {
          setMensagens((atuais) => {
            // Só faz merge se ainda estivermos no mesmo contexto
            if (hydratedChatKeyRef.current && hydratedChatKeyRef.current !== chaveAlvo) {
              return atuais
            }
            const mescladas = mesclarMensagensSeguro(atuais, remotas, escopo)
            return mescladas
          })
        }

        if (data.auditoria) {
          setAuditoria({
            ...data.auditoria,
            verificadoLocalWebCrypto: false,
          })
        }
      }
    } catch {
      // Falha silenciosa: mantém 100% da conversa local intacta
    }
  }, [familiaId, usuarioId, escopo, carregandoTenant, cachedUserId])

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
      ? config?.nome_muse_pessoal || 'Ev'
      : config?.nome_agente || 'Ev'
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
      vozes.find(
        (v) =>
          v.lang.toLowerCase().includes('pt-br') &&
          v.name
            .toLowerCase()
            .includes(vozAtiva.toLowerCase().includes('antonio') ? 'antonio' : 'francisca')
      ) || vozes.find((v) => v.lang.toLowerCase().includes('pt'))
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
      alert('Entre com o seu perfil da família para conversar no seu espaço pessoal privado.')
      return
    }

    interromperFala()
    const chaveEnvio = chatStorageKey
    const tempUser: MuseMensagem = {
      id: `u-${Date.now()}`,
      papel: 'user',
      conteudo: limpa,
      escopo,
      superficie,
      criado_em: new Date().toISOString(),
    }

    setMensagens((prev) => {
      const next = [...prev, tempUser]
      salvarChatLocal(chaveEnvio, next, '')
      return next
    })
    setInputState('')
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
      const respTexto = data.resposta || 'Prontinho! Já cuidei disso para você.'

      const msgBot: MuseMensagem = {
        id: `a-${Date.now()}`,
        papel: 'assistant',
        conteudo: respTexto,
        escopo,
        superficie,
        criado_em: new Date().toISOString(),
        metadados: {
          modo_ia: data.modo_ia_utilizado,
          pii_detectados: data.pii_mascarados,
          enclave: data.criptografado_enclave ? 'protegido' : undefined,
        },
      }
      setMensagens((prev) => {
        const next = [...prev, msgBot]
        salvarChatLocal(chaveEnvio, next, '')
        return next
      })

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
      setMensagens((prev) => {
        const next: MuseMensagem[] = [
          ...prev,
          {
            id: `err-${Date.now()}`,
            papel: 'assistant',
            conteudo:
              'Não consegui responder agora. Verifique sua conexão e tente novamente em alguns instantes.',
            escopo,
            criado_em: new Date().toISOString(),
          },
        ]
        salvarChatLocal(chaveEnvio, next, '')
        return next
      })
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
    <div className={styles.musePageShell}>
      {/* Cabeçalho Acolhedor com Alternador Família (Emerald) | Pessoal (Indigo) */}
      <div
        className={`${styles.heroCard} ${
          escopo === 'pessoal' ? styles.heroCardPessoal : styles.heroCardFamilia
        }`}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <MuseAvatar
            config={avatarAtivo}
            state={avatarState}
            size={82}
            escopo={escopo}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1
                style={{
                  fontSize: '1.6rem',
                  fontWeight: 800,
                  margin: 0,
                  color: '#0f172a',
                  letterSpacing: '-0.02em',
                }}
              >
                {nomeMuseAtivo}
              </h1>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 12px',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  backgroundColor: escopo === 'pessoal' ? '#eef2ff' : '#ecfdf5',
                  color: escopo === 'pessoal' ? '#4338ca' : '#047857',
                  border: `1px solid ${escopo === 'pessoal' ? '#c7d2fe' : '#a7f3d0'}`,
                }}
              >
                {escopo === 'pessoal' ? '🔒 Só para você' : '🏠 Família & Casa'}
                {isUnlocked ? ' • Cofre aberto' : ''}
              </span>
            </div>
            <p
              style={{
                fontSize: '0.9rem',
                color: '#475569',
                marginTop: '6px',
                lineHeight: 1.45,
                maxWidth: '580px',
              }}
            >
              {escopo === 'pessoal'
                ? `Seu espaço particular, ${usuarioNome}. Tudo o que vocês conversarem aqui fica visível somente para você.`
                : `Assistente da ${familia.nome || 'sua família'} — pronta para cuidar das luzes da casa, gastos, lista de compras e agenda do dia.`}
            </p>
          </div>
        </div>

        {/* Chave Seletora Família / Pessoal */}
        <div className={styles.scopeToggleContainer}>
          <button
            type="button"
            onClick={() => setEscopo('familia')}
            className={`${styles.scopeToggleBtn} ${
              escopo === 'familia' ? styles.scopeToggleBtnActiveFamilia : ''
            }`}
          >
            <span>🏠</span>
            <span>Casa & Família</span>
          </button>
          <button
            type="button"
            onClick={() => setEscopo('pessoal')}
            className={`${styles.scopeToggleBtn} ${
              escopo === 'pessoal' ? styles.scopeToggleBtnActivePessoal : ''
            }`}
          >
            <span>👤</span>
            <span>Pessoal</span>
          </button>
        </div>
      </div>

      {/* Navegação de Abas em Pílulas Claras */}
      <div className={styles.tabsBar}>
        {(
          [
            { id: 'conversa', rotulo: '💬 Conversar' },
            {
              id: 'aprovacoes',
              rotulo:
                aprovacoes.length > 0
                  ? `✅ Pedidos (${aprovacoes.length})`
                  : '✅ Pedidos',
            },
            {
              id: 'missoes',
              rotulo:
                missoes.length > 0
                  ? `📋 Tarefas da Ev (${missoes.length})`
                  : '📋 Tarefas da Ev',
            },
            {
              id: 'espacos',
              rotulo:
                espacos.length > 0
                  ? `✨ Projetos (${espacos.length})`
                  : '✨ Projetos',
            },
            { id: 'avatar', rotulo: '🎨 Aparência & Voz' },
            { id: 'privacidade', rotulo: '🔒 Privacidade & Memórias' },
          ] as { id: MuseTab; rotulo: string }[]
        ).map((t) => {
          const ativa = aba === t.id
          const activeClass = ativa
            ? escopo === 'pessoal'
              ? styles.tabBtnActivePessoal
              : styles.tabBtnActiveFamilia
            : ''
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setAba(t.id)}
              className={`${styles.tabBtn} ${activeClass}`}
            >
              {t.rotulo}
            </button>
          )
        })}
      </div>

      {/* ABA 1: CONVERSAR COM A EV */}
      {aba === 'conversa' && (
        <div className={styles.chatLayout}>
          {/* Card do Mascote Vivo + Controles de Voz */}
          <div
            className={`${styles.mascotStageCard} ${
              escopo === 'pessoal' ? styles.mascotStageCardPessoal : ''
            }`}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
              <MuseAvatar
                config={avatarAtivo}
                state={avatarState}
                size={168}
                escopo={escopo}
              />
              <div style={{ fontWeight: 800, fontSize: '1.12rem', color: '#0f172a' }}>
                {nomeMuseAtivo}
              </div>
              <div
                style={{
                  fontSize: '0.82rem',
                  color: '#475569',
                  padding: '5px 12px',
                  borderRadius: '9999px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                }}
              >
                {avatarState === 'listening' && '🎙️ Estou te ouvindo...'}
                {avatarState === 'thinking' && '💭 Pensando um instante...'}
                {avatarState === 'speaking' && '🔊 Respondendo em voz alta...'}
                {avatarState === 'celebrating' && '🎉 Tudo pronto!'}
                {avatarState === 'idle' && '😊 Pronta para conversar'}
              </div>
            </div>

            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                type="button"
                onClick={iniciarOuPararVoz}
                className={`btn ${
                  gravandoAudio
                    ? 'btn-danger'
                    : escopo === 'pessoal'
                    ? 'btn-primary'
                    : 'btn-emerald'
                } ${gravandoAudio ? styles.voicePulseBtn : ''}`}
                style={{
                  width: '100%',
                  borderRadius: '9999px',
                  padding: '11px 16px',
                  backgroundColor: gravandoAudio ? '#dc2626' : undefined,
                  borderColor: gravandoAudio ? '#dc2626' : undefined,
                  color: '#ffffff',
                }}
              >
                {gravandoAudio ? '⏹️ Parar e Enviar Voz' : '🎙️ Conversar por Voz'}
              </button>

              {falandoVoz && (
                <button
                  type="button"
                  onClick={interromperFala}
                  className="btn btn-secondary"
                  style={{ width: '100%', borderRadius: '9999px' }}
                >
                  ✋ Parar leitura em voz
                </button>
              )}

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  fontSize: '0.8rem',
                  color: '#475569',
                  cursor: 'pointer',
                  padding: '4px 0',
                }}
              >
                <input
                  type="checkbox"
                  checked={modoVozAuto}
                  onChange={(e) => setModoVozAuto(e.target.checked)}
                />
                <span>Ler respostas em voz alta</span>
              </label>

              <button
                type="button"
                onClick={() => setAba('avatar')}
                className="btn btn-secondary"
                style={{ width: '100%', fontSize: '0.8rem', borderRadius: '9999px' }}
              >
                🎨 Personalizar {nomeMuseAtivo}
              </button>
            </div>
          </div>

          {/* Área Principal do Chat */}
          <div className={styles.chatMainCard}>
            {/* Topo do Chat */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                paddingBottom: '12px',
                marginBottom: '12px',
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '50%',
                    backgroundColor: escopo === 'pessoal' ? '#4f46e5' : '#059669',
                    display: 'inline-block',
                  }}
                />
                <span style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>
                  {escopo === 'pessoal'
                    ? `Conversa Pessoal com ${nomeMuseAtivo}`
                    : `Conversa da Casa com ${nomeMuseAtivo}`}
                </span>
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  • Salva automaticamente
                </span>
              </div>

              {mensagens.length > 0 && (
                <button
                  type="button"
                  onClick={limparConversaLocal}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#64748b',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: '4px 8px',
                    borderRadius: '8px',
                  }}
                  title="Limpar histórico visível desta conversa"
                >
                  🧹 Limpar conversa
                </button>
              )}
            </div>

            {/* Lista de Mensagens */}
            <div className={styles.messagesBox}>
              {mensagens.length === 0 && (
                <div
                  style={{
                    margin: 'auto 0',
                    padding: '22px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '20px',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '1.6rem', marginBottom: '6px' }}>👋</div>
                  <div
                    style={{
                      fontSize: '1.02rem',
                      fontWeight: 700,
                      color: '#0f172a',
                      marginBottom: '6px',
                    }}
                  >
                    Oi, {usuarioNome.split(' ')[0]}! Como posso ajudar hoje?
                  </div>
                  <p
                    style={{
                      fontSize: '0.86rem',
                      color: '#475569',
                      marginBottom: '16px',
                      lineHeight: 1.45,
                    }}
                  >
                    {escopo === 'pessoal'
                      ? 'Este é o nosso chat particular. Você pode guardar ideias, lembretes pessoais ou tirar dúvidas comigo.'
                      : 'Você pode controlar luzes da casa, anotar compras, consultar gastos ou ver a agenda da família. Toque em uma sugestão abaixo:'}
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '8px',
                      justifyContent: 'center',
                    }}
                  >
                    {SUGESTOES_RAPIDAS.map((sug) => (
                      <button
                        key={`welcome-${sug.rotulo}`}
                        type="button"
                        disabled={enviando}
                        className={`${styles.quickChipBtn} ${
                          escopo === 'pessoal' ? styles.quickChipBtnPessoal : ''
                        }`}
                        onClick={() => enviarMensagem(sug.texto, 'web')}
                      >
                        {sug.rotulo}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mensagens.map((m) => {
                const isUser = m.papel === 'user'
                const bubbleClass = isUser
                  ? escopo === 'pessoal'
                    ? styles.msgUserPessoal
                    : styles.msgUserFamilia
                  : styles.msgAssistant
                return (
                  <div key={m.id} className={`${styles.msgBubble} ${bubbleClass}`}>
                    <div>{m.conteudo}</div>
                    {!isUser && m.metadados && (
                      <div className={styles.securityChipsRow}>
                        <span className={styles.securityChip}>🔒 Conversa privada</span>
                        {typeof m.metadados.pii_detectados === 'number' &&
                          m.metadados.pii_detectados > 0 && (
                            <span className={styles.securityChip}>
                              • Dados sensíveis protegidos
                            </span>
                          )}
                      </div>
                    )}
                  </div>
                )
              })}

              {enviando && (
                <div className={`${styles.msgBubble} ${styles.msgAssistant}`}>
                  <span style={{ color: '#475569', fontSize: '0.88rem' }}>
                    ✨ {nomeMuseAtivo} está preparando sua resposta...
                  </span>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Chips de Sugestões Rápidas sempre à mão */}
            {mensagens.length > 0 && (
              <div className={styles.quickChipsRow}>
                {SUGESTOES_RAPIDAS.map((sug) => (
                  <button
                    key={`bar-${sug.rotulo}`}
                    type="button"
                    disabled={enviando}
                    className={`${styles.quickChipBtn} ${
                      escopo === 'pessoal' ? styles.quickChipBtnPessoal : ''
                    }`}
                    onClick={() => enviarMensagem(sug.texto, 'web')}
                  >
                    {sug.rotulo}
                  </button>
                ))}
              </div>
            )}

            {/* Formulário de Envio */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                enviarMensagem(input, 'web')
              }}
              style={{
                display: 'flex',
                gap: '10px',
                marginTop: '12px',
                paddingTop: '12px',
                borderTop: '1px solid #f1f5f9',
              }}
            >
              <input
                type="text"
                className="input"
                style={{
                  flex: 1,
                  borderRadius: '9999px',
                  padding: '12px 18px',
                  backgroundColor: '#f8fafc',
                }}
                placeholder={
                  escopo === 'pessoal'
                    ? `Escreva uma mensagem particular para ${nomeMuseAtivo}...`
                    : `Peça algo para ${nomeMuseAtivo} (ex: apagar luzes, gastos, compras)...`
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={enviando}
              />
              <button
                type="submit"
                className={`btn ${escopo === 'pessoal' ? 'btn-primary' : 'btn-emerald'}`}
                style={{ borderRadius: '9999px', padding: '12px 22px' }}
                disabled={enviando || !input.trim()}
              >
                {enviando ? 'Enviando...' : 'Enviar ➤'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ABA 2: PEDIDOS PARA APROVAR */}
      {aba === 'aprovacoes' && (
        <div className="card">
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
            ✅ Pedidos Aguardando Sua Confirmação
          </h3>
          <p style={{ fontSize: '0.88rem', color: '#475569', marginBottom: '18px' }}>
            Sempre que houver um lançamento importante ou um pedido das crianças, a Ev pede o seu ok antes de concluir.
          </p>
          {aprovacoes.length === 0 ? (
            <div
              style={{
                padding: '32px 20px',
                textAlign: 'center',
                color: '#475569',
                backgroundColor: '#f8fafc',
                borderRadius: '18px',
                border: '1px solid #e2e8f0',
              }}
            >
              Tudo em dia! Nenhum pedido aguardando confirmação agora. ✨
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {aprovacoes.map((ap) => (
                <div
                  key={ap.id}
                  style={{
                    padding: '18px 20px',
                    borderRadius: '18px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderLeft: `4px solid ${ap.nivel_risco === 'alto' ? '#dc2626' : '#059669'}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '14px',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>
                      {ap.titulo_acao}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#475569', marginTop: '4px' }}>
                      {ap.descricao_impacto}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-emerald"
                      onClick={() => decidirAprovacao(ap.id, 'aprovar')}
                    >
                      ✅ Confirmar
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => decidirAprovacao(ap.id, 'recusar')}
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: TAREFAS PARA A EV */}
      {aba === 'missoes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <form onSubmit={criarMissao} className="card">
            <h3 style={{ fontSize: '1.12rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
              📋 Pedir uma Tarefa Completa para a {nomeMuseAtivo} ({escopo === 'pessoal' ? 'Pessoal 🔒' : 'Família 🏠'})
            </h3>
            <p style={{ fontSize: '0.86rem', color: '#475569', marginBottom: '14px' }}>
              Peça um planejamento ou pesquisa mais detalhada e a {nomeMuseAtivo} prepara tudo passo a passo para você.
            </p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: '240px', backgroundColor: '#f8fafc' }}
                placeholder="Ex: Monte um cardápio semanal prático e econômico para a família..."
                value={missaoObjetivo}
                onChange={(e) => setMissaoObjetivo(e.target.value)}
                required
              />
              <button
                type="submit"
                className={`btn ${escopo === 'pessoal' ? 'btn-primary' : 'btn-emerald'}`}
                disabled={criandoMissao}
              >
                {criandoMissao ? 'Preparando...' : '✨ Pedir para a Ev'}
              </button>
            </div>
          </form>

          {missoes.length === 0 ? (
            <div
              className="card"
              style={{ textAlign: 'center', color: '#475569', padding: '32px' }}
            >
              Nenhuma tarefa em andamento por aqui. Peça acima para a {nomeMuseAtivo} organizar algo para você!
            </div>
          ) : (
            missoes.map((ms) => (
              <div key={ms.id} className="card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '8px',
                    gap: '10px',
                  }}
                >
                  <strong style={{ color: '#0f172a', fontSize: '1rem' }}>{ms.titulo}</strong>
                  <span className={`badge ${ms.status === 'concluida' ? 'badge-success' : 'badge-primary'}`}>
                    {ms.status === 'concluida' ? 'Concluída' : ms.status}
                  </span>
                </div>
                <p style={{ fontSize: '0.86rem', color: '#475569', marginBottom: '12px' }}>
                  {ms.objetivo}
                </p>
                {ms.resultado_final && (
                  <div
                    style={{
                      whiteSpace: 'pre-wrap',
                      fontSize: '0.88rem',
                      color: '#0f172a',
                      lineHeight: 1.55,
                      padding: '16px',
                      borderRadius: '16px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    {ms.resultado_final}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ABA 4: PROJETOS & PLANOS */}
      {aba === 'espacos' && (
        <MuseSpacesPanel
          familiaId={familiaId}
          usuarioId={usuarioId}
          escopo={escopo}
          espacos={espacos}
          onReload={carregarOverview}
        />
      )}

      {/* ABA 5: APARÊNCIA & VOZ DA EV */}
      {aba === 'avatar' && config && (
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
      )}

      {/* ABA 6: PRIVACIDADE & MEMÓRIAS */}
      {aba === 'privacidade' && config && (
        <MusePrivacyPanel
          familiaId={familiaId}
          usuarioId={usuarioId}
          escopo={escopo}
          config={config}
          memorias={memorias}
          auditoria={auditoria}
          onReload={carregarOverview}
          onClearLocalHistory={() => {
            setMensagens([])
            salvarChatLocal(chatStorageKey, [], input)
          }}
        />
      )}
    </div>
  )
}
