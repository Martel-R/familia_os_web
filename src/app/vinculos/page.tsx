'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  buildOnboardingVinculosKey,
  useAccountLinks,
} from '@/components/onboarding/useAccountLinks'

export default function VinculosPage() {
  const {
    familiaId,
    familia,
    usuarioAtual,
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
  } = useAccountLinks()

  const [bannerOAuth, setBannerOAuth] = useState<{
    tipo: 'sucesso' | 'erro'
    texto: string
  } | null>(null)

  const [whatsUrl, setWhatsUrl] = useState('')
  const [whatsKey, setWhatsKey] = useState('')
  const [whatsInstance, setWhatsInstance] = useState('familia-os')
  const [mostrarFormWhats, setMostrarFormWhats] = useState(false)

  const [mostrarConfigHa, setMostrarConfigHa] = useState(false)
  const [haUrlInput, setHaUrlInput] = useState('https://ha.raevan.com.br')
  const [haTokenInput, setHaTokenInput] = useState('')

  const [icsNomeInput, setIcsNomeInput] = useState('Outlook & Agenda Externa')
  const [icsUrlInput, setIcsUrlInput] = useState('')
  const [recarregandoGeral, setRecarregandoGeral] = useState(false)

  useEffect(() => {
    if (whatsapp.serverUrl) setWhatsUrl(whatsapp.serverUrl)
    if (whatsapp.apiKey) setWhatsKey(whatsapp.apiKey)
    if (whatsapp.instanceName) setWhatsInstance(whatsapp.instanceName)
  }, [whatsapp.serverUrl, whatsapp.apiKey, whatsapp.instanceName])

  useEffect(() => {
    if (casa.haUrl) setHaUrlInput(casa.haUrl)
  }, [casa.haUrl])

  useEffect(() => {
    setIcsUrlInput(ics.url || '')
    setIcsNomeInput(ics.nomeCalendario || 'Outlook & Agenda Externa')
  }, [ics.url, ics.nomeCalendario])

  // Marca onboarding como visitado quando o admin abre /vinculos e lê retorno OAuth Google
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (usuarioAtual?.id && usuarioAtual.perfil === 'pai_admin') {
      try {
        const key = buildOnboardingVinculosKey(familiaId, usuarioAtual.id)
        if (!window.localStorage.getItem(key)) {
          window.localStorage.setItem(
            key,
            JSON.stringify({
              vistoEm: new Date().toISOString(),
              familiaId,
              usuarioId: usuarioAtual.id,
            })
          )
        }
      } catch {}
    }

    const params = new URLSearchParams(window.location.search)
    const connected = params.get('google_connected')
    const email = params.get('email')
    const err = params.get('google_error')

    if (connected === 'true') {
      setBannerOAuth({
        tipo: 'sucesso',
        texto: `🎉 Conta Google ${email ? `(${email}) ` : ''}conectada com sucesso à sua família!`,
      })
      void recarregarTudo()
    } else if (err) {
      setBannerOAuth({
        tipo: 'erro',
        texto: `⚠️ Não foi possível concluir a autorização Google: ${err}`,
      })
    }
  }, [familiaId, usuarioAtual, recarregarTudo])

  const handleAtualizarStatus = async () => {
    setRecarregandoGeral(true)
    try {
      await recarregarTudo()
    } finally {
      setRecarregandoGeral(false)
    }
  }

  const isAdmin = !usuarioAtual || usuarioAtual.perfil === 'pai_admin'
  const whatsConectado = whatsapp.configurado && whatsapp.estadoConexao === 'open'

  return (
    <div
      className="bg-slate-50"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '22px',
        color: '#0f172a',
      }}
    >
      {/* Hero Header — Light Horizon */}
      <div
        className="card bg-white border-slate-200"
        style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #ecfdf5 55%, #eff6ff 100%)',
          border: '1px solid #d1fae5',
          borderRadius: '24px',
          padding: '26px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '18px',
        }}
      >
        <div style={{ maxWidth: '680px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 12px',
                borderRadius: '9999px',
                fontSize: '0.75rem',
                fontWeight: 700,
                backgroundColor: '#ecfdf5',
                color: '#047857',
                border: '1px solid #a7f3d0',
              }}
            >
              🔗 Ecossistema Conectado • {familia.nome || 'Minha Família'}
            </span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '4px 12px',
                borderRadius: '9999px',
                fontSize: '0.75rem',
                fontWeight: 700,
                backgroundColor: '#eff6ff',
                color: '#1d4ed8',
                border: '1px solid #bfdbfe',
              }}
            >
              {totalConectados} de 5 serviços integrados
            </span>
          </div>

          <h1
            style={{
              fontSize: '1.65rem',
              fontWeight: 800,
              color: '#0f172a',
              letterSpacing: '-0.025em',
              margin: 0,
            }}
          >
            🔗 Vínculos & Contas da Família
          </h1>
          <p
            style={{
              fontSize: '0.92rem',
              color: '#475569',
              marginTop: '8px',
              lineHeight: 1.5,
            }}
          >
            Centralize as conexões oficiais com Google, WhatsApp da Casa, Home Assistant,
            Microsoft Outlook (.ICS) e o Cofre Zero-Knowledge da Ev em um único painel seguro.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleAtualizarStatus}
            disabled={recarregandoGeral}
            className="btn btn-secondary"
            style={{ borderRadius: '14px', padding: '10px 16px' }}
          >
            {recarregandoGeral ? '⏳ Verificando...' : '🔄 Atualizar Status'}
          </button>
          <Link
            href="/muse"
            className="btn btn-emerald"
            style={{ borderRadius: '14px', padding: '10px 18px' }}
          >
            ✨ Conversar com a Ev
          </Link>
        </div>
      </div>

      {/* Aviso se não for pai_admin */}
      {!isAdmin && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: '16px',
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
            color: '#1e40af',
            fontSize: '0.86rem',
            fontWeight: 500,
          }}
        >
          ℹ️ Você está visualizando os serviços conectados da família. Alterações administrativas
          são recomendadas para o perfil <strong>Admin da Família</strong>.
        </div>
      )}

      {/* Banner de retorno do OAuth Google */}
      {bannerOAuth && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: '16px',
            backgroundColor: bannerOAuth.tipo === 'sucesso' ? '#ecfdf5' : '#fef2f2',
            border: `1px solid ${bannerOAuth.tipo === 'sucesso' ? '#a7f3d0' : '#fecaca'}`,
            color: bannerOAuth.tipo === 'sucesso' ? '#065f46' : '#991b1b',
            fontSize: '0.88rem',
            fontWeight: 600,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <span>{bannerOAuth.texto}</span>
          <button
            type="button"
            onClick={() => setBannerOAuth(null)}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 700,
              color: 'inherit',
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Grid Principal dos Serviços */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '20px',
          alignItems: 'stretch',
        }}
      >
        {/* CARD 1: GOOGLE (AGENDA, GMAIL & DRIVE) */}
        <section
          className="card bg-white border-slate-200"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '16px',
            border: '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '16px',
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.45rem',
                  }}
                >
                  📅
                </div>
                <div>
                  <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                    Google (Agenda, Gmail & Drive)
                  </h2>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    OAuth 2.0 Oficial • Sincronização em tempo real
                  </span>
                </div>
              </div>

              <span
                className={`badge ${
                  google.connected && !google.needsAttention
                    ? 'badge-success'
                    : 'badge-warning'
                }`}
              >
                {google.carregando
                  ? 'Consultando...'
                  : google.connected && google.needsAttention
                  ? 'Atenção nas Contas'
                  : google.connected
                  ? 'Conectado'
                  : 'Desconectado'}
              </span>
            </div>

            <p style={{ fontSize: '0.86rem', color: '#475569', lineHeight: 1.5, margin: 0 }}>
              Unifica Gmail, Google Agenda, Contatos e Tarefas em todas as contas Google vinculadas
              da família para leitura e ações pela Ev Live.
            </p>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: '14px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                fontSize: '0.83rem',
                color: '#334155',
              }}
            >
              {google.accounts.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {google.accounts.map((acc) => (
                    <div
                      key={acc.email}
                      style={{
                        padding: '11px 13px',
                        borderRadius: '12px',
                        backgroundColor: '#ffffff',
                        border: `1px solid ${acc.needsReconnect ? '#fcd34d' : '#a7f3d0'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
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
                        <strong style={{ color: '#0f172a', fontSize: '0.87rem', wordBreak: 'break-all' }}>
                          {acc.email}
                        </strong>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              padding: '2px 8px',
                              borderRadius: '9999px',
                              fontSize: '0.73rem',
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
                              fontSize: '0.73rem',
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
                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: acc.needsReconnect ? '#92400e' : '#047857',
                            fontWeight: acc.needsReconnect ? 600 : 500,
                          }}
                        >
                          {acc.needsReconnect ? `⚠️ ${acc.reason}` : `✅ ${acc.reason}`}
                        </div>

                        <button
                          type="button"
                          onClick={() => void conectarGoogle('/vinculos', acc.email)}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '9px',
                            border: acc.needsReconnect ? 'none' : '1px solid #cbd5e1',
                            backgroundColor: acc.needsReconnect ? '#2563eb' : '#f8fafc',
                            color: acc.needsReconnect ? '#ffffff' : '#334155',
                            fontSize: '0.78rem',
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
              ) : google.connected ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div>
                    Conta vinculada:{' '}
                    <strong style={{ color: '#047857' }}>
                      {google.email || 'Conta Google Ativa'}
                    </strong>
                  </div>
                </div>
              ) : (
                <span>
                  Nenhuma conta Google vinculada ainda. Conecte abaixo para liberar Gmail e Google Agenda na Ev Live.
                </span>
              )}
            </div>

            {google.feedback && (
              <div
                style={{
                  fontSize: '0.81rem',
                  fontWeight: 600,
                  color: google.feedback.startsWith('⚠️') || google.feedback.startsWith('Erro')
                    ? '#b45309'
                    : '#047857',
                }}
              >
                {google.feedback}
              </div>
            )}

            {google.instrucaoOAuth && (
              <div
                style={{
                  padding: '14px',
                  borderRadius: '14px',
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  fontSize: '0.8rem',
                  color: '#92400e',
                  lineHeight: 1.52,
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: '6px' }}>
                  ⚙️ Como habilitar as credenciais Google OAuth 2.0:
                </div>
                <div>1. No Google Cloud Console, ative a Google Calendar API.</div>
                <div>2. Crie um Cliente OAuth 2.0 Web com a URI de redirecionamento:</div>
                <div
                  style={{
                    margin: '6px 0',
                    padding: '6px 10px',
                    borderRadius: '8px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #fde68a',
                    fontFamily: 'monospace',
                    fontSize: '0.76rem',
                    wordBreak: 'break-all',
                  }}
                >
                  {google.instrucaoOAuth.redirectUri}
                </div>
                <div>
                  3. Configure <code>GOOGLE_CLIENT_ID</code> e <code>GOOGLE_CLIENT_SECRET</code> no
                  ambiente do portal Web.
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
            <button
              type="button"
              onClick={() => void conectarGoogle('/vinculos')}
              className={`btn ${google.accounts.length > 0 ? 'btn-secondary' : 'btn-emerald'}`}
              style={{ flex: 1, borderRadius: '13px' }}
            >
              + Vincular outra conta Google / Gmail
            </button>
            {google.connected && (
              <button
                type="button"
                onClick={sincronizarGoogle}
                disabled={google.sincronizando}
                className="btn"
                style={{
                  borderRadius: '13px',
                  backgroundColor: '#eff6ff',
                  borderColor: '#bfdbfe',
                  color: '#1d4ed8',
                }}
              >
                {google.sincronizando ? '⏳ Sincronizando...' : '📥 Sincronizar Agora'}
              </button>
            )}
            <Link
              href="/eventos"
              className="btn btn-secondary"
              style={{ borderRadius: '13px' }}
            >
              📅 Agenda
            </Link>
          </div>
        </section>

        {/* CARD 2: WHATSAPP DA FAMÍLIA */}
        <section
          className="card bg-white border-slate-200"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '16px',
            border: '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '16px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.45rem',
                  }}
                >
                  💬
                </div>
                <div>
                  <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                    WhatsApp da Família
                  </h2>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Evolution API • Assistente Ev & Convites
                  </span>
                </div>
              </div>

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
                  ? 'Consultando...'
                  : whatsConectado
                  ? 'Conectado'
                  : whatsapp.configurado
                  ? `Instância: ${whatsapp.estadoConexao}`
                  : 'Não configurado'}
              </span>
            </div>

            <p style={{ fontSize: '0.86rem', color: '#475569', lineHeight: 1.5, margin: 0 }}>
              Conecte a instância do WhatsApp da casa para conversar com a Ev por mensagem,
              disparar lembretes familiares e enviar convites com RSVP automático.
            </p>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: '14px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                fontSize: '0.82rem',
                color: '#334155',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div>
                Instância ativa:{' '}
                <strong>{whatsapp.instanceName || 'familia-os'}</strong>
              </div>
              <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                Servidor:{' '}
                {whatsapp.serverUrl ? whatsapp.serverUrl : 'Aguardando configuração da Evolution API'}
              </div>
            </div>

            {(mostrarFormWhats || !whatsapp.configurado) && (
              <div
                style={{
                  padding: '14px',
                  borderRadius: '16px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '4px' }}>
                    URL do Servidor Evolution API
                  </label>
                  <input
                    type="url"
                    className="input"
                    placeholder="Ex: http://evolution_api:8080"
                    value={whatsUrl}
                    onChange={(e) => setWhatsUrl(e.target.value)}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div>
                    <label className="form-label" style={{ display: 'block', marginBottom: '4px' }}>
                      API Key
                    </label>
                    <input
                      type="password"
                      className="input"
                      placeholder="Global ou Instance Key"
                      value={whatsKey}
                      onChange={(e) => setWhatsKey(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ display: 'block', marginBottom: '4px' }}>
                      Nome da Instância
                    </label>
                    <input
                      type="text"
                      className="input"
                      placeholder="familia-os"
                      value={whatsInstance}
                      onChange={(e) => setWhatsInstance(e.target.value)}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={whatsapp.salvando}
                  onClick={() => salvarConfigWhatsapp(whatsUrl, whatsKey, whatsInstance)}
                  className="btn btn-emerald"
                  style={{ borderRadius: '12px' }}
                >
                  {whatsapp.salvando ? 'Salvando...' : '💾 Salvar Configuração WhatsApp'}
                </button>
              </div>
            )}

            {whatsapp.feedback && (
              <div
                style={{
                  fontSize: '0.81rem',
                  fontWeight: 600,
                  color: whatsapp.feedback.startsWith('⚠️') ? '#b45309' : '#047857',
                }}
              >
                {whatsapp.feedback}
              </div>
            )}

            {whatsapp.qrCodeBase64 && (
              <div
                style={{
                  padding: '14px',
                  borderRadius: '16px',
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px',
                  flexWrap: 'wrap',
                }}
              >
                <img
                  src={
                    whatsapp.qrCodeBase64.startsWith('data:')
                      ? whatsapp.qrCodeBase64
                      : `data:image/png;base64,${whatsapp.qrCodeBase64}`
                  }
                  alt="QR Code de Pareamento WhatsApp"
                  style={{
                    width: '160px',
                    height: '160px',
                    borderRadius: '14px',
                    backgroundColor: '#ffffff',
                    padding: '8px',
                    border: '1px solid #d1fae5',
                  }}
                />
                <div style={{ flex: 1, minWidth: '180px', fontSize: '0.81rem', color: '#065f46' }}>
                  <strong>Escaneie para parear:</strong>
                  <p style={{ marginTop: '4px', lineHeight: 1.45 }}>
                    No celular da família, abra o WhatsApp → Menu → Aparelhos conectados → Conectar
                    aparelho. O status atualizará automaticamente.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
            <button
              type="button"
              onClick={() => setMostrarFormWhats((v) => !v)}
              className="btn btn-secondary"
              style={{ borderRadius: '13px' }}
            >
              {mostrarFormWhats ? 'Ocultar Servidor' : '⚙️ Ajustar Servidor'}
            </button>
            {whatsapp.configurado && (
              <>
                <button
                  type="button"
                  disabled={whatsapp.conectando}
                  onClick={() => criarInstanciaWhatsapp()}
                  className="btn btn-secondary"
                  style={{ borderRadius: '13px' }}
                >
                  ➕ Criar Instância
                </button>
                <button
                  type="button"
                  disabled={whatsapp.conectando}
                  onClick={() => conectarQrCodeWhatsapp(1)}
                  className="btn"
                  style={{
                    borderRadius: '13px',
                    backgroundColor: '#059669',
                    borderColor: '#059669',
                    color: '#ffffff',
                  }}
                >
                  {whatsapp.conectando ? '⏳ Conectando...' : '📲 Parear QR Code'}
                </button>
                <button
                  type="button"
                  onClick={() => checarEstadoInstanciaWhatsapp()}
                  className="btn btn-secondary"
                  style={{ borderRadius: '13px' }}
                  title="Checar estado da conexão"
                >
                  🔄
                </button>
              </>
            )}
          </div>
        </section>

        {/* CARD 3: CASA INTELIGENTE (HOME ASSISTANT) */}
        <section
          className="card bg-white border-slate-200"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '16px',
            border: '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '16px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.45rem',
                  }}
                >
                  💡
                </div>
                <div>
                  <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                    Casa Inteligente (Home Assistant)
                  </h2>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Automação Residencial • Controle por Voz & Painel
                  </span>
                </div>
              </div>

              <span
                className={`badge ${casa.conectado ? 'badge-success' : 'badge-warning'}`}
              >
                {casa.carregando
                  ? 'Consultando...'
                  : casa.conectado
                  ? 'Online'
                  : 'Não conectado'}
              </span>
            </div>

            <p style={{ fontSize: '0.86rem', color: '#475569', lineHeight: 1.5, margin: 0 }}>
              Integra iluminação, climatização, portões e cenas do Home Assistant diretamente aos
              comandos de voz da Ev e ao painel da família.
            </p>

            {/* Métricas ao vivo dos dispositivos */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '10px',
              }}
            >
              <div
                style={{
                  padding: '12px',
                  borderRadius: '14px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                  {casa.totalDispositivos}
                </div>
                <div style={{ fontSize: '0.73rem', color: '#64748b', fontWeight: 600 }}>
                  Dispositivos
                </div>
              </div>
              <div
                style={{
                  padding: '12px',
                  borderRadius: '14px',
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#047857' }}>
                  {casa.dispositivosAtivos}
                </div>
                <div style={{ fontSize: '0.73rem', color: '#047857', fontWeight: 600 }}>
                  Ativos agora
                </div>
              </div>
              <div
                style={{
                  padding: '12px',
                  borderRadius: '14px',
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1d4ed8' }}>
                  {casa.luzesAcesas}
                </div>
                <div style={{ fontSize: '0.73rem', color: '#1d4ed8', fontWeight: 600 }}>
                  Luzes acesas
                </div>
              </div>
            </div>

            {mostrarConfigHa && (
              <div
                style={{
                  padding: '14px',
                  borderRadius: '16px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '4px' }}>
                    URL do Home Assistant
                  </label>
                  <input
                    type="url"
                    className="input"
                    placeholder="https://ha.sua-casa.com.br"
                    value={haUrlInput}
                    onChange={(e) => setHaUrlInput(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" style={{ display: 'block', marginBottom: '4px' }}>
                    Long-Lived Access Token (opcional se já salvo)
                  </label>
                  <input
                    type="password"
                    className="input"
                    placeholder="Cole o token do perfil do Home Assistant"
                    value={haTokenInput}
                    onChange={(e) => setHaTokenInput(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  disabled={casa.salvando}
                  onClick={async () => {
                    const ok = await salvarHomeAssistant(haUrlInput, haTokenInput)
                    if (ok) {
                      setHaTokenInput('')
                      setMostrarConfigHa(false)
                    }
                  }}
                  className="btn btn-emerald"
                  style={{ borderRadius: '12px' }}
                >
                  {casa.salvando ? 'Conectando...' : '💾 Salvar Home Assistant'}
                </button>
              </div>
            )}

            {casa.feedback && (
              <div style={{ fontSize: '0.81rem', fontWeight: 600, color: '#047857' }}>
                {casa.feedback}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
            <Link
              href="/automacao"
              className="btn btn-emerald"
              style={{ flex: 1, borderRadius: '13px' }}
            >
              🏠 Abrir Painel de Automação
            </Link>
            <button
              type="button"
              onClick={() => setMostrarConfigHa((v) => !v)}
              className="btn btn-secondary"
              style={{ borderRadius: '13px' }}
            >
              {mostrarConfigHa ? 'Fechar' : '⚙️ Configurar Token'}
            </button>
          </div>
        </section>

        {/* CARD 4: MICROSOFT OUTLOOK / CALENDÁRIO EXTERNO (FEED ICS) */}
        <section
          className="card bg-white border-slate-200"
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '16px',
            border: '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '16px',
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.45rem',
                  }}
                >
                  📆
                </div>
                <div>
                  <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                    Microsoft Outlook / Calendário Externo
                  </h2>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    Assinatura de Feed .ICS (Outlook 365, Live, iCloud)
                  </span>
                </div>
              </div>

              <span className={`badge ${ics.ativo ? 'badge-success' : 'badge-primary'}`}>
                {ics.ativo ? 'Feed Ativo' : 'Pronto p/ vincular'}
              </span>
            </div>

            <p style={{ fontSize: '0.86rem', color: '#475569', lineHeight: 1.5, margin: 0 }}>
              Adicione o link público/privado <code>.ics</code> da sua agenda profissional do
              Microsoft Outlook ou Apple Calendar para consolidar a rotina da família.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '4px' }}>
                  Identificação do Calendário
                </label>
                <input
                  type="text"
                  className="input"
                  style={{ backgroundColor: '#f8fafc' }}
                  placeholder="Ex: Outlook Trabalho do Pai"
                  value={icsNomeInput}
                  onChange={(e) => setIcsNomeInput(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label" style={{ display: 'block', marginBottom: '4px' }}>
                  URL do Feed .ICS (https:// ou webcal://)
                </label>
                <input
                  type="url"
                  className="input"
                  style={{ backgroundColor: '#f8fafc' }}
                  placeholder="https://outlook.office365.com/owa/calendar/.../reachcalendar.ics"
                  value={icsUrlInput}
                  onChange={(e) => setIcsUrlInput(e.target.value)}
                />
              </div>
            </div>

            {ics.ativo && ics.atualizadoEm && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '12px',
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  fontSize: '0.78rem',
                  color: '#065f46',
                }}
              >
                ✅ Vinculado como <strong>{ics.nomeCalendario}</strong> • Salvo em{' '}
                {new Date(ics.atualizadoEm).toLocaleString('pt-BR')}
              </div>
            )}

            {ics.feedback && (
              <div
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: ics.feedback.startsWith('⚠️') ? '#b45309' : '#047857',
                }}
              >
                {ics.feedback}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
            <button
              type="button"
              onClick={() => salvarFeedIcs(icsUrlInput, icsNomeInput)}
              className="btn"
              style={{
                flex: 1,
                borderRadius: '13px',
                backgroundColor: '#1d4ed8',
                borderColor: '#1d4ed8',
                color: '#ffffff',
              }}
            >
              💾 Salvar Feed .ICS
            </button>
            {ics.ativo && (
              <button
                type="button"
                onClick={removerFeedIcs}
                className="btn btn-danger"
                style={{ borderRadius: '13px' }}
              >
                Remover
              </button>
            )}
          </div>
        </section>
      </div>

      {/* CARD 5 EM DESTAQUE LARGURA TOTAL: COFRE ZERO-KNOWLEDGE E2EE & VOZ DA EV */}
      <section
        className="card bg-white border-slate-200"
        style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f0fdf4 50%, #eff6ff 100%)',
          border: '1px solid #a7f3d0',
          borderRadius: '24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px', maxWidth: '700px' }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '18px',
              backgroundColor: '#ffffff',
              border: '1px solid #a7f3d0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.6rem',
              flexShrink: 0,
              boxShadow: '0 4px 12px rgba(5, 150, 105, 0.12)',
            }}
          >
            🔐
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.14rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Cofre Zero-Knowledge E2EE & Voz Neural da {evSecurity.nomeAgente}
              </h2>
              <span className="badge badge-success">🛡️ AES-256-GCM Ativo</span>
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
                {vault.isUnlocked
                  ? '🔓 Sessão Desbloqueada'
                  : vault.isConfigured
                  ? '🔒 Protegido por Chave Mestra'
                  : '✨ Pronto para Configurar Chave'}
              </span>
            </div>

            <p style={{ fontSize: '0.87rem', color: '#475569', lineHeight: 1.5, margin: 0 }}>
              Criptografia ponta-a-ponta derivada localmente no navegador via WebCrypto
              (PBKDF2-SHA256 + AES-256-GCM) com mascaramento de PII no Enclave Soberano. Voz neural
              ativa: <strong>{evSecurity.vozRotulo}</strong>.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={testarVozEv}
            className="btn btn-secondary"
            style={{ borderRadius: '14px' }}
          >
            {evSecurity.testandoVoz ? '⏹️ Parar Prévia' : '🔊 Ouvir Voz da Ev'}
          </button>
          <Link
            href="/cofre"
            className="btn"
            style={{
              borderRadius: '14px',
              backgroundColor: '#eff6ff',
              borderColor: '#bfdbfe',
              color: '#1d4ed8',
            }}
          >
            🔐 Abrir Cofre E2EE
          </Link>
          <Link
            href="/muse"
            className="btn btn-emerald"
            style={{ borderRadius: '14px' }}
          >
            🎧 Ir para a Central da Ev
          </Link>
        </div>
      </section>
    </div>
  )
}
