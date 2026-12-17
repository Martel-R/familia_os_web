'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  buildOnboardingVinculosKey,
  useAccountLinks,
} from './useAccountLinks'

export function AdminAccountLinksModal() {
  const pathname = usePathname()
  const router = useRouter()
  const {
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
    conectarGoogle,
    salvarConfigWhatsapp,
    criarInstanciaWhatsapp,
    conectarQrCodeWhatsapp,
    salvarFeedIcs,
    testarVozEv,
  } = useAccountLinks()

  const [aberto, setAberto] = useState(false)
  const [abaWhatsAberta, setAbaWhatsAberta] = useState(false)
  const [whatsUrlInput, setWhatsUrlInput] = useState('')
  const [whatsKeyInput, setWhatsKeyInput] = useState('')
  const [whatsInstInput, setWhatsInstInput] = useState('familia-os')
  const [icsInput, setIcsInput] = useState('')

  useEffect(() => {
    if (whatsapp.serverUrl) setWhatsUrlInput(whatsapp.serverUrl)
    if (whatsapp.apiKey) setWhatsKeyInput(whatsapp.apiKey)
    if (whatsapp.instanceName) setWhatsInstInput(whatsapp.instanceName)
  }, [whatsapp.serverUrl, whatsapp.apiKey, whatsapp.instanceName])

  useEffect(() => {
    if (ics.url) setIcsInput(ics.url)
  }, [ics.url])

  // Gatilho automático no primeiro acesso do Admin (pai_admin)
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (carregandoTenant) return
    if (!usuarioAtual?.id || usuarioAtual.perfil !== 'pai_admin') {
      setAberto(false)
      return
    }
    if (pathname === '/login' || pathname === '/vinculos') {
      setAberto(false)
      return
    }

    try {
      const flagKey = buildOnboardingVinculosKey(familiaId, usuarioAtual.id)
      const jaVisto = window.localStorage.getItem(flagKey)
      if (!jaVisto) {
        setAberto(true)
      }
    } catch {}
  }, [carregandoTenant, familiaId, usuarioAtual, pathname])

  const gravarFlagOnboarding = () => {
    if (typeof window === 'undefined' || !usuarioAtual?.id) return
    try {
      const flagKey = buildOnboardingVinculosKey(familiaId, usuarioAtual.id)
      window.localStorage.setItem(
        flagKey,
        JSON.stringify({
          vistoEm: new Date().toISOString(),
          familiaId,
          usuarioId: usuarioAtual.id,
        })
      )
    } catch {}
  }

  const handleConfigurarDepois = () => {
    gravarFlagOnboarding()
    setAberto(false)
  }

  const handleAbrirCentralCompleta = () => {
    gravarFlagOnboarding()
    setAberto(false)
    router.push('/vinculos')
  }

  const handleConectarGoogleAgora = async (loginHint?: string) => {
    gravarFlagOnboarding()
    await conectarGoogle('/vinculos', loginHint)
  }

  if (!aberto) return null

  const whatsConectado = whatsapp.configurado && whatsapp.estadoConexao === 'open'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-vinculos-titulo"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 11000,
        backgroundColor: 'rgba(15, 23, 42, 0.36)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '18px',
      }}
    >
      <div
        className="card bg-white border-slate-200"
        style={{
          width: '100%',
          maxWidth: '780px',
          maxHeight: '90vh',
          overflowY: 'auto',
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '26px',
          padding: '26px 28px',
          boxShadow: '0 24px 48px -12px rgba(15, 23, 42, 0.16)',
          color: '#0f172a',
        }}
      >
        {/* Cabeçalho Light Horizon */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '14px',
            padding: '18px 20px',
            borderRadius: '20px',
            background: 'linear-gradient(135deg, #f8fafc 0%, #ecfdf5 55%, #eff6ff 100%)',
            border: '1px solid #d1fae5',
            marginBottom: '20px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  backgroundColor: '#ecfdf5',
                  color: '#047857',
                  border: '1px solid #a7f3d0',
                }}
              >
                ✨ Boas-Vindas Admin • {familia.nome || 'Sua Família'}
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  border: '1px solid #bfdbfe',
                }}
              >
                {totalConectados} de 5 módulos prontos
              </span>
            </div>

            <h2
              id="onboarding-vinculos-titulo"
              style={{
                fontSize: '1.32rem',
                fontWeight: 800,
                color: '#0f172a',
                letterSpacing: '-0.02em',
                margin: 0,
              }}
            >
              🔗 Vincule as Contas & Serviços da sua Família
            </h2>
            <p
              style={{
                fontSize: '0.88rem',
                color: '#475569',
                lineHeight: 1.48,
                margin: 0,
              }}
            >
              Olá, <strong>{usuarioAtual?.nome?.split(' ')[0] || 'Admin'}</strong>! Conecte os serviços
              abaixo para que a Ev sincronize agendas, envie avisos no WhatsApp e controle a casa
              inteligente com proteção Zero-Knowledge.
            </p>
          </div>

          <button
            type="button"
            onClick={handleConfigurarDepois}
            title="Configurar depois"
            style={{
              backgroundColor: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '50%',
              width: '34px',
              height: '34px',
              cursor: 'pointer',
              color: '#475569',
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Lista dos 5 Serviços Conectáveis */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* 1. GOOGLE (Google Agenda, Gmail & Drive) */}
          <div
            className="bg-slate-50 border-slate-200"
            style={{
              padding: '16px 18px',
              borderRadius: '18px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '14px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.25rem',
                  }}
                >
                  📅
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.96rem', color: '#0f172a' }}>
                      Google (Google Agenda, Gmail & Drive)
                    </strong>
                    <span
                      className={`badge ${
                        google.connected && !google.needsAttention
                          ? 'badge-success'
                          : 'badge-warning'
                      }`}
                    >
                      {google.carregando
                        ? 'Verificando...'
                        : google.connected && google.needsAttention
                        ? `${google.accounts.length} conta(s) • Atenção`
                        : google.connected
                        ? `Conectado • ${google.accounts.length || 1} conta(s)`
                        : 'Não vinculado'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>
                    Unifique Gmail, Google Agenda, Contatos e Tarefas em quantas contas Google quiser.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleConectarGoogleAgora()}
                className={`btn ${google.accounts.length > 0 ? 'btn-secondary' : 'btn-emerald'}`}
                style={{ padding: '8px 15px', fontSize: '0.82rem', borderRadius: '12px' }}
              >
                + Vincular outra conta Google / Gmail
              </button>
            </div>

            {google.accounts.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '2px' }}>
                {google.accounts.map((acc) => (
                  <div
                    key={acc.email}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '12px',
                      backgroundColor: '#ffffff',
                      border: `1px solid ${acc.needsReconnect ? '#fcd34d' : '#a7f3d0'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <strong style={{ fontSize: '0.85rem', color: '#0f172a', wordBreak: 'break-all' }}>
                        {acc.email}
                      </strong>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px 8px',
                            borderRadius: '9999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            backgroundColor: acc.hasGmail ? '#ecfdf5' : '#fffbeb',
                            color: acc.hasGmail ? '#047857' : '#b45309',
                            border: `1px solid ${acc.hasGmail ? '#a7f3d0' : '#fde68a'}`,
                          }}
                        >
                          📧 Gmail: {acc.hasGmail ? 'Ativo' : 'Pendente'}
                        </span>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px 8px',
                            borderRadius: '9999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            backgroundColor: acc.hasCalendar ? '#ecfdf5' : '#fffbeb',
                            color: acc.hasCalendar ? '#047857' : '#b45309',
                            border: `1px solid ${acc.hasCalendar ? '#a7f3d0' : '#fde68a'}`,
                          }}
                        >
                          📅 Agenda: {acc.hasCalendar ? 'Ativa' : 'Pendente'}
                        </span>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <span
                        style={{
                          fontSize: '0.77rem',
                          color: acc.needsReconnect ? '#92400e' : '#047857',
                          fontWeight: acc.needsReconnect ? 600 : 500,
                        }}
                      >
                        {acc.needsReconnect ? `⚠️ ${acc.reason}` : `✅ ${acc.reason}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleConectarGoogleAgora(acc.email)}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '8px',
                          border: acc.needsReconnect ? 'none' : '1px solid #cbd5e1',
                          backgroundColor: acc.needsReconnect ? '#2563eb' : '#f8fafc',
                          color: acc.needsReconnect ? '#ffffff' : '#334155',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        🔄 Reconectar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {google.instrucaoOAuth && (
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '14px',
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  fontSize: '0.79rem',
                  color: '#92400e',
                  lineHeight: 1.5,
                }}
              >
                <strong>⚙️ Configuração OAuth Google necessária no servidor:</strong>{' '}
                {google.instrucaoOAuth.mensagem}
                <div style={{ marginTop: '4px' }}>
                  URI de callback autorizada:{' '}
                  <code
                    style={{
                      backgroundColor: '#ffffff',
                      padding: '2px 6px',
                      borderRadius: '6px',
                      border: '1px solid #fde68a',
                    }}
                  >
                    {google.instrucaoOAuth.redirectUri}
                  </code>
                </div>
              </div>
            )}
          </div>

          {/* 2. WHATSAPP DA FAMÍLIA */}
          <div
            className="bg-slate-50 border-slate-200"
            style={{
              padding: '16px 18px',
              borderRadius: '18px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '14px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.25rem',
                  }}
                >
                  💬
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.96rem', color: '#0f172a' }}>
                      WhatsApp da Família
                    </strong>
                    <span
                      className={`badge ${
                        whatsConectado
                          ? 'badge-success'
                          : whatsapp.configurado
                          ? 'badge-primary'
                          : 'badge-warning'
                      }`}
                    >
                      {whatsapp.carregando
                        ? 'Verificando...'
                        : whatsConectado
                        ? `Ativo (${whatsapp.instanceName})`
                        : whatsapp.configurado
                        ? `Configurado (${whatsapp.estadoConexao})`
                        : 'Aguardando vínculo'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>
                    Permite falar com a Ev pelo WhatsApp e receber alertas e convites de eventos.
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setAbaWhatsAberta((v) => !v)}
                className="btn btn-secondary"
                style={{ padding: '8px 15px', fontSize: '0.82rem', borderRadius: '12px' }}
              >
                {abaWhatsAberta ? 'Fechar ajuste' : '⚙️ Configurar WhatsApp'}
              </button>
            </div>

            {abaWhatsAberta && (
              <div
                style={{
                  padding: '14px',
                  borderRadius: '14px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                    gap: '10px',
                  }}
                >
                  <input
                    type="url"
                    className="input"
                    placeholder="URL Evolution API (ex: http://evolution_api:8080)"
                    value={whatsUrlInput}
                    onChange={(e) => setWhatsUrlInput(e.target.value)}
                  />
                  <input
                    type="password"
                    className="input"
                    placeholder="API Key da instância"
                    value={whatsKeyInput}
                    onChange={(e) => setWhatsKeyInput(e.target.value)}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Instância (ex: familia-os)"
                    value={whatsInstInput}
                    onChange={(e) => setWhatsInstInput(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-emerald"
                    style={{ padding: '8px 14px', fontSize: '0.8rem' }}
                    disabled={whatsapp.salvando}
                    onClick={() =>
                      salvarConfigWhatsapp(whatsUrlInput, whatsKeyInput, whatsInstInput)
                    }
                  >
                    {whatsapp.salvando ? 'Salvando...' : '💾 Salvar Servidor'}
                  </button>
                  {whatsapp.configurado && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '8px 14px', fontSize: '0.8rem' }}
                        disabled={whatsapp.conectando}
                        onClick={() => criarInstanciaWhatsapp()}
                      >
                        ➕ Criar Instância
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{
                          padding: '8px 14px',
                          fontSize: '0.8rem',
                          backgroundColor: '#1d4ed8',
                          borderColor: '#1d4ed8',
                        }}
                        disabled={whatsapp.conectando}
                        onClick={() => conectarQrCodeWhatsapp(1)}
                      >
                        📲 Gerar QR Code
                      </button>
                    </>
                  )}
                </div>
                {whatsapp.feedback && (
                  <div style={{ fontSize: '0.8rem', color: '#047857', fontWeight: 600 }}>
                    {whatsapp.feedback}
                  </div>
                )}
                {whatsapp.qrCodeBase64 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                    <img
                      src={
                        whatsapp.qrCodeBase64.startsWith('data:')
                          ? whatsapp.qrCodeBase64
                          : `data:image/png;base64,${whatsapp.qrCodeBase64}`
                      }
                      alt="QR Code WhatsApp"
                      style={{
                        width: '150px',
                        height: '150px',
                        borderRadius: '14px',
                        border: '1px solid #e2e8f0',
                        padding: '6px',
                        backgroundColor: '#ffffff',
                      }}
                    />
                    <span style={{ fontSize: '0.8rem', color: '#475569', maxWidth: '280px' }}>
                      Abra o WhatsApp no celular → Aparelhos conectados → Conectar um aparelho.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3. CASA INTELIGENTE (HOME ASSISTANT) */}
          <div
            className="bg-slate-50 border-slate-200"
            style={{
              padding: '16px 18px',
              borderRadius: '18px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '14px',
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.25rem',
                }}
              >
                💡
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '0.96rem', color: '#0f172a' }}>
                    Casa Inteligente (Home Assistant)
                  </strong>
                  <span
                    className={`badge ${casa.conectado ? 'badge-success' : 'badge-warning'}`}
                  >
                    {casa.carregando
                      ? 'Consultando...'
                      : casa.conectado
                      ? `${casa.dispositivosAtivos} ativos de ${casa.totalDispositivos} dispositivos`
                      : 'Pronto para conectar'}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>
                  Controle luzes, ar-condicionado, cenas e sensores por voz com a Ev.
                </div>
              </div>
            </div>

            <Link
              href="/automacao"
              onClick={gravarFlagOnboarding}
              className="btn btn-secondary"
              style={{ padding: '8px 15px', fontSize: '0.82rem', borderRadius: '12px' }}
            >
              🏠 Abrir Automação
            </Link>
          </div>

          {/* 4. MICROSOFT OUTLOOK / CALENDÁRIO EXTERNO (FEED ICS) */}
          <div
            className="bg-slate-50 border-slate-200"
            style={{
              padding: '16px 18px',
              borderRadius: '18px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '14px',
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.25rem',
                  }}
                >
                  📆
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.96rem', color: '#0f172a' }}>
                      Microsoft Outlook / Calendário Externo (Feed ICS)
                    </strong>
                    <span className={`badge ${ics.ativo ? 'badge-success' : 'badge-primary'}`}>
                      {ics.ativo ? 'Feed .ICS Ativo' : 'Opcional'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '2px' }}>
                    Vincule agendas corporativas do Outlook 365 ou iCloud via link seguro .ics.
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="url"
                className="input"
                style={{ flex: 1, minWidth: '230px', padding: '9px 13px', fontSize: '0.83rem' }}
                placeholder="https://outlook.office365.com/owa/calendar/.../calendar.ics"
                value={icsInput}
                onChange={(e) => setIcsInput(e.target.value)}
              />
              <button
                type="button"
                onClick={() => salvarFeedIcs(icsInput)}
                className="btn btn-secondary"
                style={{ padding: '8px 15px', fontSize: '0.82rem', borderRadius: '12px' }}
              >
                💾 Salvar .ICS
              </button>
            </div>
            {ics.feedback && (
              <div style={{ fontSize: '0.78rem', color: '#047857', fontWeight: 600 }}>
                {ics.feedback}
              </div>
            )}
          </div>

          {/* 5. COFRE ZERO-KNOWLEDGE E2EE & VOZ DA EV */}
          <div
            style={{
              padding: '16px 18px',
              borderRadius: '18px',
              background: 'linear-gradient(135deg, #ecfdf5 0%, #eff6ff 100%)',
              border: '1px solid #a7f3d0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '14px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #a7f3d0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.25rem',
                }}
              >
                🔐
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '0.96rem', color: '#0f172a' }}>
                    Cofre Zero-Knowledge E2EE & Voz da Ev
                  </strong>
                  <span className="badge badge-success">
                    🛡️ AES-256-GCM Ativo
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: '2px' }}>
                  {vault.isUnlocked
                    ? 'Chave Mestra desbloqueada'
                    : vault.isConfigured
                    ? 'Cofre protegido por Chave Mestra'
                    : 'Pronto para criar Chave Mestra'}{' '}
                  • Voz: <strong>{evSecurity.vozRotulo}</strong>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={testarVozEv}
                className="btn btn-secondary"
                style={{ padding: '7px 12px', fontSize: '0.8rem', borderRadius: '12px' }}
              >
                {evSecurity.testandoVoz ? '⏹️ Parar' : '🔊 Ouvir Ev'}
              </button>
              <Link
                href="/cofre"
                onClick={gravarFlagOnboarding}
                className="btn btn-secondary"
                style={{ padding: '7px 12px', fontSize: '0.8rem', borderRadius: '12px' }}
              >
                🔐 Cofre
              </Link>
              <Link
                href="/muse"
                onClick={gravarFlagOnboarding}
                className="btn btn-emerald"
                style={{ padding: '7px 13px', fontSize: '0.8rem', borderRadius: '12px' }}
              >
                ✨ Falar com a Ev
              </Link>
            </div>
          </div>
        </div>

        {/* Rodapé de Ações do Wizard */}
        <div
          style={{
            marginTop: '22px',
            paddingTop: '16px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <button
            type="button"
            onClick={handleConfigurarDepois}
            className="btn btn-secondary"
            style={{ borderRadius: '14px', padding: '10px 18px' }}
          >
            Configurar depois
          </button>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleAbrirCentralCompleta}
              className="btn"
              style={{
                borderRadius: '14px',
                padding: '10px 18px',
                backgroundColor: '#eff6ff',
                borderColor: '#bfdbfe',
                color: '#1d4ed8',
              }}
            >
              🔗 Abrir Central de Vínculos (/vinculos)
            </button>
            <button
              type="button"
              onClick={handleConfigurarDepois}
              className="btn btn-emerald"
              style={{ borderRadius: '14px', padding: '10px 20px' }}
            >
              ✅ Concluir & Entrar na Casa
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
