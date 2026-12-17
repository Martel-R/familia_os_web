'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useFamilia } from '@/lib/tenant/FamiliaContext'

interface DispositivoCasa {
  id: string
  entity_id: string
  dominio: string
  nome: string
  comodo: string
  tipo: string
  esta_ligado: boolean
  disponivel: boolean
  valor_status: string
}

type FiltroDispositivo = 'todos' | 'luzes' | 'ligados'

export default function AutomacaoPage() {
  const { familiaId, familia } = useFamilia()
  const [dispositivos, setDispositivos] = useState<DispositivoCasa[]>([])
  const [conectado, setConectado] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [acionandoId, setAcionandoId] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const [filtro, setFiltro] = useState<FiltroDispositivo>('todos')
  const [mostrarConfigHa, setMostrarConfigHa] = useState(false)
  const [haUrl, setHaUrl] = useState('https://ha.raevan.com.br')
  const [haToken, setHaToken] = useState('')

  const carregarDispositivos = useCallback(async () => {
    setCarregando(true)
    try {
      const res = await fetch(`/api/muse/home/devices?familia_id=${encodeURIComponent(familiaId)}`, {
        cache: 'no-store',
      })
      if (res.ok) {
        const data = await res.json()
        setConectado(Boolean(data.conectado))
        setDispositivos(Array.isArray(data.dispositivos) ? data.dispositivos : [])
      }
    } catch {
      setAviso('Não conseguimos consultar os aparelhos da casa agora.')
    } finally {
      setCarregando(false)
    }
  }, [familiaId])

  useEffect(() => {
    carregarDispositivos()
  }, [carregarDispositivos])

  const controlar = async (alvo: string, acao: string) => {
    setAcionandoId(alvo)
    setAviso('')
    try {
      const res = await fetch('/api/muse/home/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ familia_id: familiaId, alvo, acao }),
      })
      const data = await res.json()
      if (data.mensagem) setAviso(data.mensagem)
      await carregarDispositivos()
    } catch {
      setAviso('Não foi possível enviar o comando para a casa agora.')
    } finally {
      setAcionandoId(null)
    }
  }

  const salvarConexaoHa = async () => {
    setAviso('')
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
      if (res.ok) {
        setHaToken('')
        setMostrarConfigHa(false)
        setAviso('✅ Casa Inteligente conectada com sucesso!')
        await carregarDispositivos()
      }
    } catch {
      setAviso('Não foi possível salvar os dados de conexão.')
    }
  }

  const luzesAcesas = dispositivos.filter((d) => d.tipo === 'luz' && d.esta_ligado && d.disponivel)
  const totalLuzes = dispositivos.filter((d) => d.tipo === 'luz').length

  const dispositivosFiltrados = dispositivos.filter((d) => {
    if (filtro === 'luzes') return d.tipo === 'luz'
    if (filtro === 'ligados') return d.esta_ligado && d.disponivel
    return true
  })

  const iconeDispositivo = (d: DispositivoCasa): string => {
    if (d.tipo === 'luz') return '💡'
    if (d.dominio === 'cover') return '🪟'
    if (d.dominio === 'scene') return '✨'
    if (d.dominio === 'climate') return '❄️'
    return '🔌'
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Cabeçalho Acolhedor da Casa Inteligente */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f0fdf4 65%, #fffbeb 100%)',
          borderColor: '#d1fae5',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '18px',
        }}
      >
        <div>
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
                backgroundColor: conectado ? '#ecfdf5' : '#f1f5f9',
                color: conectado ? '#047857' : '#475569',
                border: `1px solid ${conectado ? '#a7f3d0' : '#e2e8f0'}`,
              }}
            >
              {conectado ? '🟢 Casa Conectada' : '⚪ Aguardando Conexão'}
            </span>
            {conectado && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 12px',
                  borderRadius: '9999px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  backgroundColor: luzesAcesas.length > 0 ? '#fffbeb' : '#f8fafc',
                  color: luzesAcesas.length > 0 ? '#b45309' : '#64748b',
                  border: `1px solid ${luzesAcesas.length > 0 ? '#fde68a' : '#e2e8f0'}`,
                }}
              >
                {luzesAcesas.length > 0
                  ? `💡 ${luzesAcesas.length} ${luzesAcesas.length === 1 ? 'luz acesa' : 'luzes acesas'}`
                  : '🌙 Todas as luzes apagadas'}
              </span>
            )}
          </div>

          <h1
            style={{
              fontSize: '1.7rem',
              fontWeight: 800,
              color: '#0f172a',
              letterSpacing: '-0.025em',
            }}
          >
            💡 Casa Inteligente • {familia.nome || 'Nossa Casa'}
          </h1>
          <p style={{ color: '#475569', fontSize: '0.9rem', marginTop: '5px' }}>
            {conectado
              ? `Acenda ou apague luzes e aparelhos com um toque, ou peça por voz para a Ev.`
              : 'Conecte o Home Assistant da sua casa para controlar luzes e ambientes por aqui e pela Ev.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {luzesAcesas.length > 0 && (
            <button
              type="button"
              onClick={() => controlar('todas_luzes', 'turn_off')}
              disabled={acionandoId !== null}
              className="btn btn-danger"
              style={{ borderRadius: '9999px' }}
            >
              🌙 Apagar Tudo ({luzesAcesas.length})
            </button>
          )}
          <Link
            href="/muse"
            className="btn btn-emerald"
            style={{ borderRadius: '9999px' }}
          >
            ✨ Pedir para a Ev
          </Link>
          <button
            type="button"
            onClick={carregarDispositivos}
            className="btn btn-secondary"
            style={{ borderRadius: '9999px' }}
          >
            🔄 Atualizar
          </button>
          <button
            type="button"
            onClick={() => setMostrarConfigHa((v) => !v)}
            className="btn btn-secondary"
            style={{ borderRadius: '9999px' }}
          >
            ⚙️ Conexão
          </button>
        </div>
      </div>

      {/* Feedback Amigável */}
      {aviso && (
        <div
          className="card"
          style={{
            padding: '14px 18px',
            fontSize: '0.9rem',
            color: '#0f172a',
            backgroundColor: '#ecfdf5',
            borderColor: '#a7f3d0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso('')}
            style={{
              background: 'none',
              border: 'none',
              color: '#047857',
              cursor: 'pointer',
              fontWeight: 700,
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Painel Recolhível de Conexão com o Home Assistant */}
      {mostrarConfigHa && (
        <div className="card" style={{ display: 'grid', gap: '14px' }}>
          <div>
            <h3 style={{ fontWeight: 700, fontSize: '1.08rem', color: '#0f172a' }}>
              ⚙️ Conexão com o Home Assistant da Casa
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#475569', marginTop: '3px' }}>
              Informe o endereço da sua central e a chave de acesso. Os dados ficam protegidos com segurança para a sua família.
            </p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px' }}>
                Endereço da Casa (URL)
              </label>
              <input
                type="url"
                className="input"
                style={{ backgroundColor: '#f8fafc' }}
                value={haUrl}
                onChange={(e) => setHaUrl(e.target.value)}
                placeholder="https://ha.sua-casa.com.br"
              />
            </div>
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: '6px' }}>
                Chave de Acesso do Home Assistant
              </label>
              <input
                type="password"
                className="input"
                style={{ backgroundColor: '#f8fafc' }}
                value={haToken}
                onChange={(e) => setHaToken(e.target.value)}
                placeholder="Cole aqui o token de acesso de longa duração..."
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" onClick={salvarConexaoHa} className="btn btn-emerald">
              💾 Salvar Conexão
            </button>
            <button
              type="button"
              onClick={() => setMostrarConfigHa(false)}
              className="btn btn-secondary"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Filtros Rápidos em Pílulas Claras */}
      {dispositivos.length > 0 && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {(
            [
              { id: 'todos', rotulo: `🏠 Todos (${dispositivos.length})` },
              { id: 'luzes', rotulo: `💡 Luzes (${totalLuzes})` },
              {
                id: 'ligados',
                rotulo: `✨ Acesos / Ligados (${
                  dispositivos.filter((d) => d.esta_ligado && d.disponivel).length
                })`,
              },
            ] as { id: FiltroDispositivo; rotulo: string }[]
          ).map((f) => {
            const ativo = filtro === f.id
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltro(f.id)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '9999px',
                  border: `1px solid ${ativo ? '#a7f3d0' : '#e2e8f0'}`,
                  backgroundColor: ativo ? '#ecfdf5' : '#ffffff',
                  color: ativo ? '#047857' : '#475569',
                  fontWeight: 600,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  transition: 'all 0.16s ease',
                }}
              >
                {f.rotulo}
              </button>
            )
          })}
        </div>
      )}

      {/* Lista de Dispositivos */}
      {carregando ? (
        <div
          className="card"
          style={{ textAlign: 'center', color: '#475569', padding: '40px 24px' }}
        >
          ✨ Verificando luzes e aparelhos da casa...
        </div>
      ) : dispositivos.length === 0 ? (
        <div
          className="card"
          style={{ textAlign: 'center', color: '#475569', padding: '40px 24px' }}
        >
          Nenhum aparelho encontrado ainda. Toque em <strong>⚙️ Conexão</strong> acima para conectar a casa à Ev.
        </div>
      ) : dispositivosFiltrados.length === 0 ? (
        <div
          className="card"
          style={{ textAlign: 'center', color: '#475569', padding: '32px 24px' }}
        >
          Nenhum item encontrado neste filtro no momento.
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(285px, 1fr))',
            gap: '18px',
          }}
        >
          {dispositivosFiltrados.map((d) => {
            const ligado = d.esta_ligado && d.disponivel
            const rotuloAcao =
              acionandoId === d.entity_id
                ? '...'
                : !d.disponivel
                ? 'Indisponível'
                : d.dominio === 'scene'
                ? 'Ativar'
                : d.dominio === 'cover'
                ? d.esta_ligado
                  ? 'Fechar'
                  : 'Abrir'
                : d.tipo === 'luz'
                ? d.esta_ligado
                  ? 'Apagar'
                  : 'Acender'
                : d.esta_ligado
                ? 'Desligar'
                : 'Ligar'

            return (
              <div
                key={d.id}
                className="card"
                title={d.entity_id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '14px',
                  padding: '20px 22px',
                  opacity: d.disponivel ? 1 : 0.65,
                  backgroundColor: ligado ? '#ffffff' : '#ffffff',
                  borderColor: !d.disponivel
                    ? '#fde68a'
                    : ligado
                    ? '#a7f3d0'
                    : '#e2e8f0',
                  boxShadow: ligado
                    ? '0 4px 16px -4px rgba(5, 150, 105, 0.12), 0 1px 3px rgba(15, 23, 42, 0.04)'
                    : undefined,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '46px',
                      height: '46px',
                      borderRadius: '16px',
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.35rem',
                      backgroundColor: !d.disponivel
                        ? '#fffbeb'
                        : ligado
                        ? '#ecfdf5'
                        : '#f1f5f9',
                      border: `1px solid ${
                        !d.disponivel ? '#fde68a' : ligado ? '#a7f3d0' : '#e2e8f0'
                      }`,
                    }}
                  >
                    {iconeDispositivo(d)}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <h3
                      style={{
                        fontSize: '0.98rem',
                        fontWeight: 700,
                        color: '#0f172a',
                        lineHeight: 1.3,
                      }}
                    >
                      {d.nome}
                    </h3>
                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: '#64748b',
                        marginTop: '3px',
                      }}
                    >
                      {d.comodo}
                    </div>
                    <div
                      style={{
                        marginTop: '6px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        color: !d.disponivel
                          ? '#b45309'
                          : ligado
                          ? '#047857'
                          : '#64748b',
                      }}
                    >
                      <span
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          backgroundColor: !d.disponivel
                            ? '#f59e0b'
                            : ligado
                            ? '#10b981'
                            : '#cbd5e1',
                        }}
                      />
                      <span>{d.valor_status}</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!d.disponivel || acionandoId === d.entity_id}
                  onClick={() =>
                    controlar(
                      d.entity_id,
                      d.dominio === 'scene'
                        ? 'turn_on'
                        : d.dominio === 'cover'
                        ? d.esta_ligado
                          ? 'close_cover'
                          : 'open_cover'
                        : d.esta_ligado
                        ? 'turn_off'
                        : 'turn_on'
                    )
                  }
                  className={`btn ${
                    !d.disponivel
                      ? 'btn-secondary'
                      : ligado
                      ? 'btn-secondary'
                      : 'btn-emerald'
                  }`}
                  style={{
                    borderRadius: '9999px',
                    padding: '9px 16px',
                    fontSize: '0.82rem',
                    flexShrink: 0,
                    ...(ligado
                      ? {
                          backgroundColor: '#fef2f2',
                          borderColor: '#fecaca',
                          color: '#dc2626',
                        }
                      : {}),
                  }}
                >
                  {rotuloAcao}
                </button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
