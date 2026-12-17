'use client'

import { useState, useEffect, useCallback } from 'react'
import { useFamilia } from '@/lib/tenant/FamiliaContext'
import { useVault } from '@/lib/crypto/VaultContext'
import { fetchMuseConfig } from '@/lib/muse/museClient'
import {
  VOZES_FOFINHAS_EV,
  VOZ_EV_PADRAO,
  falarComVozFofinhaEv,
  normalizarVozEvId,
  pararVozFofinhaEv,
} from '@/lib/muse/evVoice'

export function buildOnboardingVinculosKey(familiaId: string, usuarioId: string): string {
  return `familia_os_onboarding_vinculos_${familiaId}_${usuarioId}`
}

export function buildIcsStorageKey(familiaId: string): string {
  return `familia_os_ics_feed_${familiaId}`
}

export interface DiagnosedGoogleAccountItem {
  email: string
  valid: boolean
  hasGmail: boolean
  hasCalendar: boolean
  needsReconnect: boolean
  reason: string
  updatedAt?: string
}

export interface GoogleAccountState {
  carregando: boolean
  configured: boolean
  connected: boolean
  email?: string
  hasGmail?: boolean
  hasCalendar?: boolean
  updatedAt?: string
  needsAttention?: boolean
  accounts: DiagnosedGoogleAccountItem[]
  sincronizando: boolean
  feedback?: string
  instrucaoOAuth?: {
    mensagem: string
    redirectUri: string
  } | null
}

export interface WhatsappAccountState {
  carregando: boolean
  configurado: boolean
  serverUrl: string
  apiKey: string
  instanceName: string
  estadoConexao: string
  qrCodeBase64: string | null
  salvando: boolean
  conectando: boolean
  feedback?: string
}

export interface HomeAssistantDeviceSummary {
  id: string
  nome: string
  tipo: string
  esta_ligado: boolean
  disponivel: boolean
}

export interface HomeAssistantState {
  carregando: boolean
  conectado: boolean
  totalDispositivos: number
  dispositivosAtivos: number
  luzesAcesas: number
  haUrl: string
  salvando: boolean
  feedback?: string
}

export interface IcsFeedState {
  url: string
  nomeCalendario: string
  ativo: boolean
  atualizadoEm?: string
  feedback?: string
}

export interface EvSecurityVoiceState {
  vozId: string
  vozRotulo: string
  nomeAgente: string
  modoIa: string
  testandoVoz: boolean
}

export function useAccountLinks() {
  const { familiaId, familia, usuarioAtual, carregandoTenant } = useFamilia()
  const vault = useVault()

  const [google, setGoogle] = useState<GoogleAccountState>({
    carregando: true,
    configured: false,
    connected: false,
    accounts: [],
    sincronizando: false,
    instrucaoOAuth: null,
  })

  const [whatsapp, setWhatsapp] = useState<WhatsappAccountState>({
    carregando: true,
    configurado: false,
    serverUrl: '',
    apiKey: '',
    instanceName: 'familia-os',
    estadoConexao: 'desconectado',
    qrCodeBase64: null,
    salvando: false,
    conectando: false,
  })

  const [casa, setCasa] = useState<HomeAssistantState>({
    carregando: true,
    conectado: false,
    totalDispositivos: 0,
    dispositivosAtivos: 0,
    luzesAcesas: 0,
    haUrl: 'https://ha.raevan.com.br',
    salvando: false,
  })

  const [ics, setIcs] = useState<IcsFeedState>({
    url: '',
    nomeCalendario: 'Outlook & Agenda Externa',
    ativo: false,
  })

  const [evSecurity, setEvSecurity] = useState<EvSecurityVoiceState>({
    vozId: VOZ_EV_PADRAO,
    vozRotulo: VOZES_FOFINHAS_EV[0].rotulo,
    nomeAgente: 'Ev',
    modoIa: 'hibrido_blindado',
    testandoVoz: false,
  })

  // 1. Google Status
  const carregarGoogle = useCallback(async () => {
    setGoogle((prev) => ({ ...prev, carregando: true }))
    try {
      const qs = familiaId ? `?familiaId=${encodeURIComponent(familiaId)}` : ''
      const res = await fetch(`/api/google-calendar/status${qs}`, { cache: 'no-store' })
      const data = await res.json()
      setGoogle((prev) => ({
        ...prev,
        carregando: false,
        configured: Boolean(data.configured),
        connected: Boolean(data.connected),
        email: typeof data.email === 'string' ? data.email : undefined,
        hasGmail: Boolean(data.hasGmail),
        hasCalendar: Boolean(data.hasCalendar),
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        needsAttention: Boolean(data.needsAttention),
        accounts: Array.isArray(data.accounts) ? data.accounts : [],
      }))
    } catch {
      setGoogle((prev) => ({ ...prev, carregando: false }))
    }
  }, [familiaId])

  const conectarGoogle = useCallback(
    async (returnTo: string = '/vinculos', loginHint?: string) => {
      setGoogle((prev) => ({ ...prev, feedback: undefined, instrucaoOAuth: null }))
      try {
        const originParam =
          typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : ''
        const returnParam = encodeURIComponent(returnTo)
        const hintQuery = loginHint ? `&loginHint=${encodeURIComponent(loginHint)}` : ''
        const res = await fetch(
          `/api/google-calendar/auth-url?origin=${originParam}&returnTo=${returnParam}${hintQuery}`,
          { cache: 'no-store' }
        )
      const data = await res.json()
      if (!data.configured || !data.url) {
        setGoogle((prev) => ({
          ...prev,
          configured: false,
          instrucaoOAuth: {
            mensagem:
              data.message ||
              'Credenciais GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET ainda não estão definidas no servidor.',
            redirectUri:
              data.redirectUri || 'https://familia.martel.page/api/google-calendar/callback',
          },
        }))
        return false
      }
      if (typeof window !== 'undefined') {
        window.location.href = data.url
      }
      return true
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao iniciar OAuth do Google.'
      setGoogle((prev) => ({ ...prev, feedback: `Erro: ${msg}` }))
      return false
    }
  }, [])

  const sincronizarGoogle = useCallback(async () => {
    setGoogle((prev) => ({ ...prev, sincronizando: true, feedback: undefined }))
    try {
      const res = await fetch('/api/google-calendar/sync', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Falha na sincronização com o Google.')
      }
      setGoogle((prev) => ({
        ...prev,
        sincronizando: false,
        feedback: `✅ Sincronizado! Importados: ${data.importadosDoGoogle ?? 0} • Enviados: ${data.enviadosParaOGoogle ?? 0}`,
      }))
      await carregarGoogle()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao sincronizar agenda.'
      setGoogle((prev) => ({
        ...prev,
        sincronizando: false,
        feedback: `⚠️ ${msg}`,
      }))
    }
  }, [carregarGoogle])

  // 2. WhatsApp Evolution API
  const checarEstadoInstanciaWhatsapp = useCallback(async () => {
    try {
      const res = await fetch('/api/whatsapp/instance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'status', familiaId }),
      })
      const data = await res.json()
      const estado = data?.instance?.state || data?.state || 'desconectado'
      setWhatsapp((prev) => ({
        ...prev,
        estadoConexao: String(estado),
        qrCodeBase64: estado === 'open' ? null : prev.qrCodeBase64,
      }))
    } catch {
      setWhatsapp((prev) => ({ ...prev, estadoConexao: 'desconectado' }))
    }
  }, [familiaId])

  const carregarWhatsapp = useCallback(async () => {
    setWhatsapp((prev) => ({ ...prev, carregando: true }))
    try {
      const res = await fetch(
        `/api/whatsapp/config?familiaId=${encodeURIComponent(familiaId)}`,
        { cache: 'no-store' }
      )
      const data = await res.json()
      if (data.configurado) {
        setWhatsapp((prev) => ({
          ...prev,
          carregando: false,
          configurado: true,
          serverUrl: data.serverUrl || '',
          apiKey: data.apiKey || '',
          instanceName: data.instanceName || 'familia-os',
        }))
        await checarEstadoInstanciaWhatsapp()
      } else {
        setWhatsapp((prev) => ({
          ...prev,
          carregando: false,
          configurado: false,
          estadoConexao: 'desconectado',
        }))
      }
    } catch {
      setWhatsapp((prev) => ({ ...prev, carregando: false }))
    }
  }, [familiaId, checarEstadoInstanciaWhatsapp])

  const salvarConfigWhatsapp = useCallback(
    async (serverUrl: string, apiKey: string, instanceName: string) => {
      if (!serverUrl.trim() || !apiKey.trim() || !instanceName.trim()) {
        setWhatsapp((prev) => ({
          ...prev,
          feedback: '⚠️ Preencha a URL da Evolution API, API Key e Nome da Instância.',
        }))
        return false
      }
      setWhatsapp((prev) => ({ ...prev, salvando: true, feedback: undefined }))
      try {
        const res = await fetch('/api/whatsapp/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            familiaId,
            serverUrl: serverUrl.trim(),
            apiKey: apiKey.trim(),
            instanceName: instanceName.trim(),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          throw new Error(data.error || 'Erro ao salvar configuração do WhatsApp.')
        }
        setWhatsapp((prev) => ({
          ...prev,
          salvando: false,
          configurado: true,
          serverUrl: serverUrl.trim().replace(/\/+$/, ''),
          apiKey: apiKey.trim(),
          instanceName: instanceName.trim(),
          feedback: '✅ Servidor WhatsApp vinculado com sucesso!',
        }))
        await checarEstadoInstanciaWhatsapp()
        return true
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Erro ao salvar.'
        setWhatsapp((prev) => ({
          ...prev,
          salvando: false,
          feedback: `⚠️ ${msg}`,
        }))
        return false
      }
    },
    [familiaId, checarEstadoInstanciaWhatsapp]
  )

  const conectarQrCodeWhatsapp = useCallback(
    async (tentativa = 1) => {
      setWhatsapp((prev) => ({ ...prev, conectando: true, feedback: undefined }))
      try {
        const res = await fetch('/api/whatsapp/instance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ acao: 'connect', familiaId }),
        })
        const data = await res.json()
        if (data?.instance?.state === 'open' || data?.state === 'open') {
          setWhatsapp((prev) => ({
            ...prev,
            conectando: false,
            estadoConexao: 'open',
            qrCodeBase64: null,
            feedback: '🎉 WhatsApp da família conectado e ativo!',
          }))
          return
        }

        const imgBase64: string | undefined = data?.base64 || data?.qrcode?.base64
        if (imgBase64) {
          setWhatsapp((prev) => ({
            ...prev,
            conectando: false,
            qrCodeBase64: imgBase64,
            feedback: '📲 Escaneie o QR Code com o WhatsApp da família.',
          }))
          return
        }

        if (tentativa <= 4) {
          setTimeout(() => {
            void conectarQrCodeWhatsapp(tentativa + 1)
          }, 1500)
          return
        }

        setWhatsapp((prev) => ({
          ...prev,
          conectando: false,
          feedback:
            'ℹ️ A instância está inicializando. Se ainda não existir, clique em "Criar Instância" primeiro.',
        }))
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Erro ao obter QR Code.'
        setWhatsapp((prev) => ({
          ...prev,
          conectando: false,
          feedback: `⚠️ ${msg}`,
        }))
      }
    },
    [familiaId]
  )

  const criarInstanciaWhatsapp = useCallback(async () => {
    setWhatsapp((prev) => ({ ...prev, conectando: true, feedback: undefined }))
    try {
      const res = await fetch('/api/whatsapp/instance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'create', familiaId }),
      })
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      setWhatsapp((prev) => ({
        ...prev,
        feedback: '✅ Instância preparada! Gerando QR Code de pareamento...',
      }))
      await conectarQrCodeWhatsapp(1)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao criar instância.'
      setWhatsapp((prev) => ({
        ...prev,
        conectando: false,
        feedback: `⚠️ ${msg}`,
      }))
    }
  }, [familiaId, conectarQrCodeWhatsapp])

  // Polling de pareamento enquanto QR Code estiver aberto
  useEffect(() => {
    if (!whatsapp.qrCodeBase64) return
    const timer = setInterval(async () => {
      try {
        const res = await fetch('/api/whatsapp/instance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ acao: 'status', familiaId }),
        })
        const data = await res.json()
        const estado = data?.instance?.state || data?.state
        if (estado === 'open') {
          setWhatsapp((prev) => ({
            ...prev,
            estadoConexao: 'open',
            qrCodeBase64: null,
            feedback: '🎉 WhatsApp conectado com sucesso!',
          }))
        }
      } catch {}
    }, 3000)
    return () => clearInterval(timer)
  }, [whatsapp.qrCodeBase64, familiaId])

  // 3. Casa Inteligente (Home Assistant)
  const carregarCasaInteligente = useCallback(async () => {
    setCasa((prev) => ({ ...prev, carregando: true }))
    try {
      const res = await fetch(
        `/api/muse/home/devices?familia_id=${encodeURIComponent(familiaId)}`,
        { cache: 'no-store' }
      )
      if (res.ok) {
        const data = await res.json()
        const lista: HomeAssistantDeviceSummary[] = Array.isArray(data.dispositivos)
          ? data.dispositivos
          : []
        const ativos = lista.filter((d) => d.disponivel && d.esta_ligado).length
        const luzes = lista.filter(
          (d) => d.tipo === 'luz' && d.disponivel && d.esta_ligado
        ).length
        setCasa((prev) => ({
          ...prev,
          carregando: false,
          conectado: Boolean(data.conectado),
          totalDispositivos: lista.length,
          dispositivosAtivos: ativos,
          luzesAcesas: luzes,
        }))
        return
      }
      setCasa((prev) => ({ ...prev, carregando: false }))
    } catch {
      setCasa((prev) => ({ ...prev, carregando: false }))
    }
  }, [familiaId])

  const salvarHomeAssistant = useCallback(
    async (haUrl: string, haToken: string) => {
      if (!haUrl.trim()) return false
      setCasa((prev) => ({ ...prev, salvando: true, feedback: undefined }))
      try {
        const res = await fetch('/api/muse/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            familia_id: familiaId,
            ha_base_url: haUrl.trim(),
            ...(haToken.trim() ? { ha_token: haToken.trim() } : {}),
          }),
        })
        if (!res.ok) throw new Error('Falha ao salvar Home Assistant.')
        setCasa((prev) => ({
          ...prev,
          salvando: false,
          haUrl: haUrl.trim(),
          feedback: '✅ Conexão com Home Assistant atualizada!',
        }))
        await carregarCasaInteligente()
        return true
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Erro ao conectar Home Assistant.'
        setCasa((prev) => ({
          ...prev,
          salvando: false,
          feedback: `⚠️ ${msg}`,
        }))
        return false
      }
    },
    [familiaId, carregarCasaInteligente]
  )

  // 4. Microsoft Outlook / Calendário Externo (Feed ICS)
  const carregarIcsLocal = useCallback(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(buildIcsStorageKey(familiaId))
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<IcsFeedState>
        if (typeof parsed.url === 'string' && parsed.url.trim()) {
          setIcs({
            url: parsed.url,
            nomeCalendario: parsed.nomeCalendario || 'Outlook & Agenda Externa',
            ativo: true,
            atualizadoEm: parsed.atualizadoEm,
          })
          return
        }
      }
      setIcs({
        url: '',
        nomeCalendario: 'Outlook & Agenda Externa',
        ativo: false,
      })
    } catch {}
  }, [familiaId])

  const salvarFeedIcs = useCallback(
    (rawUrl: string, nomeCalendario?: string) => {
      const limpa = rawUrl.trim()
      if (!limpa) {
        setIcs((prev) => ({
          ...prev,
          feedback: '⚠️ Cole uma URL .ics válida do Microsoft Outlook, Apple ou calendário externo.',
        }))
        return false
      }
      const normalizada = limpa.startsWith('webcal://')
        ? limpa.replace(/^webcal:\/\//i, 'https://')
        : limpa

      if (!/^https?:\/\/.+/i.test(normalizada)) {
        setIcs((prev) => ({
          ...prev,
          feedback: '⚠️ A URL do calendário deve começar com https://, http:// ou webcal://.',
        }))
        return false
      }

      const payload: IcsFeedState = {
        url: normalizada,
        nomeCalendario: (nomeCalendario || 'Outlook & Agenda Externa').trim(),
        ativo: true,
        atualizadoEm: new Date().toISOString(),
        feedback: '✅ Feed ICS externo vinculado e salvo para a família!',
      }

      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(
            buildIcsStorageKey(familiaId),
            JSON.stringify({
              url: payload.url,
              nomeCalendario: payload.nomeCalendario,
              ativo: true,
              atualizadoEm: payload.atualizadoEm,
            })
          )
        } catch {}
      }

      setIcs(payload)
      return true
    },
    [familiaId]
  )

  const removerFeedIcs = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(buildIcsStorageKey(familiaId))
      } catch {}
    }
    setIcs({
      url: '',
      nomeCalendario: 'Outlook & Agenda Externa',
      ativo: false,
      feedback: 'Feed ICS removido.',
    })
  }, [familiaId])

  // 5. Cofre Zero-Knowledge & Voz da Ev
  const carregarEvSecurity = useCallback(async () => {
    try {
      const cfg = await fetchMuseConfig(familiaId, usuarioAtual?.id)
      const vozResolvida = normalizarVozEvId(cfg.voz_preferida || VOZ_EV_PADRAO)
      const perfilVoz =
        VOZES_FOFINHAS_EV.find((v) => v.id === vozResolvida) || VOZES_FOFINHAS_EV[0]
      setEvSecurity((prev) => ({
        ...prev,
        vozId: perfilVoz.id,
        vozRotulo: perfilVoz.rotulo,
        nomeAgente: cfg.nome_agente || 'Ev',
        modoIa: cfg.modo_ia_soberana,
      }))
    } catch {}
  }, [familiaId, usuarioAtual?.id])

  const testarVozEv = useCallback(() => {
    if (evSecurity.testandoVoz) {
      pararVozFofinhaEv()
      setEvSecurity((prev) => ({ ...prev, testandoVoz: false }))
      return
    }
    const perfil =
      VOZES_FOFINHAS_EV.find((v) => v.id === evSecurity.vozId) || VOZES_FOFINHAS_EV[0]
    void falarComVozFofinhaEv(perfil.frasePrevia, perfil.id, {
      onStart: () => setEvSecurity((prev) => ({ ...prev, testandoVoz: true })),
      onEnd: () => setEvSecurity((prev) => ({ ...prev, testandoVoz: false })),
      onError: () => setEvSecurity((prev) => ({ ...prev, testandoVoz: false })),
    })
  }, [evSecurity.testandoVoz, evSecurity.vozId])

  const recarregarTudo = useCallback(async () => {
    carregarIcsLocal()
    await Promise.all([
      carregarGoogle(),
      carregarWhatsapp(),
      carregarCasaInteligente(),
      carregarEvSecurity(),
    ])
  }, [
    carregarIcsLocal,
    carregarGoogle,
    carregarWhatsapp,
    carregarCasaInteligente,
    carregarEvSecurity,
  ])

  useEffect(() => {
    if (carregandoTenant) return
    void recarregarTudo()
  }, [carregandoTenant, recarregarTudo])

  const totalConectados =
    (google.connected ? 1 : 0) +
    (whatsapp.configurado && whatsapp.estadoConexao === 'open'
      ? 1
      : whatsapp.configurado
      ? 1
      : 0) +
    (casa.conectado ? 1 : 0) +
    (ics.ativo ? 1 : 0) +
    1 // Cofre AES-256-GCM & Voz da Ev ativo por arquitetura

  return {
    familiaId,
    familia,
    usuarioAtual,
    carregandoTenant,
    vault,
    google,
    whatsapp,
    casa,
    ics,
    evSecurity,
    totalConectados,
    recarregarTudo,
    conectarGoogle,
    sincronizarGoogle,
    salvarConfigWhatsapp,
    criarInstanciaWhatsapp,
    conectarQrCodeWhatsapp,
    checarEstadoInstanciaWhatsapp,
    salvarHomeAssistant,
    salvarFeedIcs,
    removerFeedIcs,
    testarVozEv,
  }
}
