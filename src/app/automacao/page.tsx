'use client'

import { useCallback, useEffect, useState } from 'react'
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

export default function AutomacaoPage() {
  const { familiaId } = useFamilia()
  const [dispositivos, setDispositivos] = useState<DispositivoCasa[]>([])
  const [conectado, setConectado] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [acionandoId, setAcionandoId] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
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
      setAviso('Não foi possível consultar os dispositivos da casa no momento.')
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
      setAviso('Falha ao enviar comando ao Home Assistant.')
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
        setAviso('🔒 Home Assistant vinculado com token criptografado no Enclave AES-256-GCM!')
        await carregarDispositivos()
      }
    } catch {
      setAviso('Erro ao salvar conexão do Home Assistant.')
    }
  }

  const luzesAcesas = dispositivos.filter(d => d.tipo === 'luz' && d.esta_ligado && d.disponivel)

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.025em' }}>
            🏠 Automação & Casa Inteligente (Ev + Home Assistant)
          </h1>
          <p style={{ color: 'var(--texto-secundario)', fontSize: '0.875rem', marginTop: '4px' }}>
            {conectado
              ? `Conectado ao Home Assistant • ${dispositivos.length} dispositivos reais sincronizados com a Ev`
              : 'Vincule o Home Assistant da família (token protegido por AES-256-GCM no Enclave)'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          {luzesAcesas.length > 0 && (
            <button
              type="button"
              onClick={() => controlar('todas_luzes', 'turn_off')}
              disabled={acionandoId !== null}
              className="btn btn-danger"
            >
              💡 Desligar Luzes Acesas ({luzesAcesas.length})
            </button>
          )}
          <button type="button" onClick={carregarDispositivos} className="btn">
            🔄 Atualizar
          </button>
          <button type="button" onClick={() => setMostrarConfigHa(v => !v)} className="btn">
            🔐 Configurar Home Assistant
          </button>
        </div>
      </div>

      {aviso && (
        <div className="card" style={{ marginBottom: '18px', borderLeft: '4px solid var(--cor-primaria)', padding: '12px 16px', fontSize: '0.9rem' }}>
          {aviso}
        </div>
      )}

      {mostrarConfigHa && (
        <div className="card" style={{ marginBottom: '24px', display: 'grid', gap: '12px' }}>
          <h3 style={{ fontWeight: 600 }}>🔒 Conexão Criptografada Home Assistant (Por Família)</h3>
          <input
            type="url"
            className="input"
            value={haUrl}
            onChange={e => setHaUrl(e.target.value)}
            placeholder="https://ha.sua-casa.com.br"
          />
          <input
            type="password"
            className="input"
            value={haToken}
            onChange={e => setHaToken(e.target.value)}
            placeholder="Long-Lived Access Token do Home Assistant (cifrado com AES-256-GCM)"
          />
          <div>
            <button type="button" onClick={salvarConexaoHa} className="btn btn-primary">
              Salvar no Enclave Criptografado
            </button>
          </div>
        </div>
      )}

      {carregando ? (
        <div className="card">Sincronizando dispositivos reais do Home Assistant...</div>
      ) : dispositivos.length === 0 ? (
        <div className="card">
          Nenhum dispositivo retornado ainda. Clique em <strong>Configurar Home Assistant</strong> para vincular sua casa à Ev.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '18px' }}>
          {dispositivos.map(d => (
            <div
              key={d.id}
              className="card"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
                opacity: d.disponivel ? 1 : 0.62,
                borderLeft: !d.disponivel
                  ? '4px solid #f59e0b'
                  : d.esta_ligado
                  ? '4px solid var(--cor-sucesso)'
                  : '4px solid var(--texto-secundario)',
              }}
            >
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600 }}>{d.nome}</h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--texto-secundario)', marginTop: '3px' }}>
                  {d.comodo} • <code>{d.entity_id}</code>
                </p>
                <div
                  style={{
                    marginTop: '8px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    color: !d.disponivel ? '#f59e0b' : d.esta_ligado ? 'var(--cor-sucesso)' : 'var(--texto-secundario)',
                  }}
                >
                  {d.valor_status}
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
                className={`btn ${d.esta_ligado ? 'btn-danger' : 'btn-primary'}`}
              >
                {acionandoId === d.entity_id
                  ? '...'
                  : !d.disponivel
                  ? 'Offline'
                  : d.dominio === 'scene'
                  ? 'Ativar'
                  : d.dominio === 'cover'
                  ? d.esta_ligado
                    ? 'Fechar'
                    : 'Abrir'
                  : d.esta_ligado
                  ? 'Desligar'
                  : 'Ligar'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
