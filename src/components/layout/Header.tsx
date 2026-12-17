'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import styles from './layout.module.css'
import { supabase } from '@/lib/supabase/client'
import { useFamilia } from '@/lib/tenant/FamiliaContext'

interface HeaderProps {
  onToggleMobileMenu?: () => void
}

export function Header({ onToggleMobileMenu }: HeaderProps) {
  const router = useRouter()
  const { familia, usuarioAtual, atualizarNomeFamilia, entrarComCodigoConvite } = useFamilia()
  const [usuarioEmail, setUsuarioEmail] = useState<string | null>(null)
  const [modalFamiliaAberto, setModalFamiliaAberto] = useState(false)
  const [novoNomeFamilia, setNovoNomeFamilia] = useState('')
  const [codigoConviteInput, setCodigoConviteInput] = useState('')
  const [copiado, setCopiado] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    async function checarAuth() {
      const { data } = await supabase.auth.getUser()
      if (data?.user?.email) {
        setUsuarioEmail(data.user.email)
      }
    }

    checarAuth()

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUsuarioEmail(session?.user?.email || null)
    })

    return () => {
      sub.subscription.unsubscribe()
    }
  }, [])

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setUsuarioEmail(null)
    router.push('/login')
    router.refresh()
  }

  const abrirModalFamilia = () => {
    setNovoNomeFamilia(familia.nome || '')
    setCodigoConviteInput('')
    setModalFamiliaAberto(true)
  }

  const copiarCodigo = async () => {
    if (!familia.codigo_convite) return
    try {
      await navigator.clipboard.writeText(familia.codigo_convite)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch {}
  }

  const handleSalvarNomeFamilia = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!novoNomeFamilia.trim() || salvando) return
    setSalvando(true)
    try {
      await atualizarNomeFamilia(novoNomeFamilia.trim())
      setModalFamiliaAberto(false)
    } catch (err: any) {
      alert('Erro ao atualizar família: ' + err.message)
    } finally {
      setSalvando(false)
    }
  }

  const handleVincularConvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!codigoConviteInput.trim() || salvando) return
    setSalvando(true)
    try {
      await entrarComCodigoConvite(codigoConviteInput.trim())
      setModalFamiliaAberto(false)
      window.location.reload()
    } catch (err: any) {
      alert('Erro ao trocar de família: ' + err.message)
    } finally {
      setSalvando(false)
    }
  }

  const nomeExibicao =
    usuarioAtual?.nome || (usuarioEmail ? usuarioEmail.split('@')[0] : '')
  const inicialUsuario = nomeExibicao ? nomeExibicao.charAt(0).toUpperCase() : 'F'

  return (
    <>
      <header className={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {onToggleMobileMenu && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              className={styles.mobileMenuBtn}
              aria-label="Abrir menu"
            >
              ☰
            </button>
          )}
          <button
            type="button"
            onClick={abrirModalFamilia}
            style={{
              cursor: 'pointer',
              border: '1px solid #a7f3d0',
              backgroundColor: '#ecfdf5',
              color: '#047857',
              borderRadius: '9999px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '7px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              transition: 'all 0.16s ease',
            }}
            title="Toque para ver o código de convite ou alterar o nome da família"
          >
            <span>🏠 {familia.nome || 'Minha Família'}</span>
            {familia.codigo_convite && (
              <span
                style={{
                  fontWeight: 500,
                  fontSize: '0.75rem',
                  color: '#059669',
                  backgroundColor: '#ffffff',
                  padding: '1px 8px',
                  borderRadius: '9999px',
                  border: '1px solid #d1fae5',
                }}
              >
                Convite: {familia.codigo_convite}
              </span>
            )}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {usuarioAtual?.perfil === 'pai_admin' && (
            <Link
              href="/vinculos"
              className="btn btn-secondary"
              style={{
                padding: '7px 13px',
                fontSize: '0.78rem',
                borderRadius: '9999px',
                textDecoration: 'none',
                borderColor: '#a7f3d0',
                backgroundColor: '#f0fdf4',
                color: '#047857',
              }}
              title="Gerenciar vínculos de contas e integrações da família"
            >
              <span>🔗</span>
              <span>Vínculos & Contas</span>
            </Link>
          )}
          <a
            href="/api/download/apk"
            download="familia-os.apk"
            className="btn btn-secondary"
            style={{
              padding: '7px 13px',
              fontSize: '0.78rem',
              borderRadius: '9999px',
              textDecoration: 'none',
            }}
            title="Baixar a versão mais recente do aplicativo Android (.APK)"
          >
            <span>📲</span>
            <span>Baixar App (.APK)</span>
          </a>

          {usuarioEmail ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '9px',
                  padding: '4px 10px 4px 5px',
                  borderRadius: '9999px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div
                  style={{
                    width: '30px',
                    height: '30px',
                    borderRadius: '50%',
                    backgroundColor: '#eef2ff',
                    color: '#4338ca',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {inicialUsuario}
                </div>
                <div style={{ textAlign: 'left', lineHeight: 1.2 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
                    {nomeExibicao}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                    {usuarioEmail}
                  </div>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="btn btn-secondary"
                style={{ padding: '7px 12px', fontSize: '0.78rem', borderRadius: '9999px' }}
              >
                Sair
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="btn btn-emerald"
              style={{ padding: '8px 16px', fontSize: '0.82rem', borderRadius: '9999px' }}
            >
              Entrar
            </Link>
          )}
        </div>
      </header>

      {modalFamiliaAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.35)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '460px',
              backgroundColor: '#ffffff',
              borderRadius: '24px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0f172a' }}>
                🏠 Espaço da Sua Família
              </h2>
              <button
                type="button"
                onClick={() => setModalFamiliaAberto(false)}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  fontSize: '0.95rem',
                  cursor: 'pointer',
                  color: '#475569',
                }}
              >
                ✕
              </button>
            </div>

            {familia.codigo_convite && (
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '18px',
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  marginBottom: '18px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.76rem', color: '#047857', fontWeight: 600 }}>
                    Código para convidar familiares
                  </div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#065f46', letterSpacing: '0.06em' }}>
                    {familia.codigo_convite}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copiarCodigo}
                  className="btn btn-secondary"
                  style={{ fontSize: '0.78rem', padding: '7px 13px', borderRadius: '9999px' }}
                >
                  {copiado ? '✅ Copiado!' : '📋 Copiar'}
                </button>
              </div>
            )}

            <form onSubmit={handleSalvarNomeFamilia} style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Nome da Família ou Casa</label>
                <input
                  type="text"
                  className="input"
                  style={{ backgroundColor: '#f8fafc' }}
                  value={novoNomeFamilia}
                  onChange={(e) => setNovoNomeFamilia(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn btn-emerald" disabled={salvando}>
                {salvando ? 'Salvando...' : 'Salvar Nome da Família'}
              </button>
            </form>

            <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '16px 0' }} />

            <form onSubmit={handleVincularConvite} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label className="form-label" style={{ marginBottom: 0 }}>
                Entrar em outra Família com Código de Convite
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="input"
                  style={{ backgroundColor: '#f8fafc' }}
                  placeholder="Ex: MARTEL"
                  value={codigoConviteInput}
                  onChange={(e) => setCodigoConviteInput(e.target.value.toUpperCase())}
                />
                <button type="submit" className="btn btn-secondary" disabled={salvando || !codigoConviteInput.trim()}>
                  Entrar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
