'use client'

import React, { useState, useEffect } from 'react'
import { useVault } from '@/lib/crypto/VaultContext'
import {
  MuseAuditVerification,
  MuseChecklistItem,
  MuseEspaco,
  MuseFullConfig,
  MuseMemoria,
  MuseSpaceData,
  buildInitialSpaceDataFromPrompt,
  verifyAuditChainLocally,
} from '@/lib/muse/museClient'
import { MuseEscopo } from './MuseAvatar'

interface SpacesPanelProps {
  familiaId: string
  usuarioId?: string | null
  escopo: MuseEscopo
  espacos: MuseEspaco[]
  onReload: () => Promise<void>
}

export function MuseSpacesPanel({
  familiaId,
  usuarioId,
  escopo,
  espacos,
  onReload,
}: SpacesPanelProps) {
  const { isUnlocked, encryptText, decryptText, isEncrypted } = useVault()
  const [prompt, setPrompt] = useState('')
  const [usarE2EE, setUsarE2EE] = useState(false)
  const [criando, setCriando] = useState(false)
  const [decryptedMap, setDecryptedMap] = useState<Record<string, MuseSpaceData>>({})

  useEffect(() => {
    let ativo = true
    async function resolverEspacosE2EE() {
      const novo: Record<string, MuseSpaceData> = {}
      for (const sp of espacos) {
        if (sp.criptografado_e2ee && sp.conteudo_e2ee && isEncrypted(sp.conteudo_e2ee)) {
          if (isUnlocked) {
            try {
              const raw = await decryptText(sp.conteudo_e2ee)
              novo[sp.id] = JSON.parse(raw) as MuseSpaceData
            } catch {}
          }
        } else if (sp.dados_estruturados) {
          const d = sp.dados_estruturados as Record<string, unknown>
          novo[sp.id] = {
            orcamento_meta: Number(d.orcamento_meta) || 0,
            orcamento_gasto: Number(d.orcamento_gasto) || 0,
            checklist: Array.isArray(d.checklist) ? (d.checklist as MuseChecklistItem[]) : [],
            notas: typeof d.notas === 'string' ? d.notas : '',
          }
        }
      }
      if (ativo) setDecryptedMap(novo)
    }
    resolverEspacosE2EE()
    return () => {
      ativo = false
    }
  }, [espacos, isUnlocked, decryptText, isEncrypted])

  const handleCriarEspaco = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!prompt.trim() || criando) return
    if (usarE2EE && !isUnlocked) {
      alert('Desbloqueie a Chave Mestra Zero-Knowledge na aba Privacidade ou Cofre antes de criar um Espaço E2EE.')
      return
    }
    setCriando(true)
    try {
      const localInit = buildInitialSpaceDataFromPrompt(prompt)
      const payload: Record<string, unknown> = {
        familia_id: familiaId,
        usuario_id: usuarioId || null,
        escopo,
        prompt: prompt.trim(),
        titulo: localInit.titulo,
        icone: localInit.icone,
        cor_tema: localInit.cor_tema,
        criptografado_e2ee: usarE2EE,
      }

      if (usarE2EE) {
        payload.conteudo_e2ee = await encryptText(JSON.stringify(localInit.data))
        payload.dados_estruturados = {}
      }

      const res = await fetch('/api/muse/spaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('Falha ao criar Espaço Muse')
      setPrompt('')
      await onReload()
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao criar Espaço')
    } finally {
      setCriando(false)
    }
  }

  const toggleItemChecklist = async (sp: MuseEspaco, itemId: string) => {
    const atual = decryptedMap[sp.id]
    if (!atual) return
    const novoData: MuseSpaceData = {
      ...atual,
      checklist: atual.checklist.map((c) =>
        c.id === itemId ? { ...c, concluido: !c.concluido } : c
      ),
    }
    setDecryptedMap((prev) => ({ ...prev, [sp.id]: novoData }))

    const patchBody: Record<string, unknown> = {
      criptografado_e2ee: sp.criptografado_e2ee,
    }
    if (sp.criptografado_e2ee) {
      if (!isUnlocked) return
      patchBody.conteudo_e2ee = await encryptText(JSON.stringify(novoData))
      patchBody.dados_estruturados = {}
    } else {
      patchBody.dados_estruturados = novoData
    }

    await fetch(`/api/muse/spaces/${sp.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patchBody),
    })
  }

  const excluirEspaco = async (id: string) => {
    if (!confirm('Deseja excluir este Espaço Muse?')) return
    await fetch(`/api/muse/spaces/${id}?familia_id=${familiaId}`, { method: 'DELETE' })
    await onReload()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <form onSubmit={handleCriarEspaco} className="card" style={{ borderLeft: '4px solid var(--cor-primaria)' }}>
        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '6px' }}>
          ✨ Criar Novo Espaço Sob Medida ({escopo === 'pessoal' ? 'Privado Pessoal 🔒' : 'Compartilhado Família 🏠'})
        </h3>
        <p style={{ fontSize: '0.82rem', color: 'var(--texto-secundario)', marginBottom: '12px' }}>
          Descreva uma ideia em 1 frase (ex: &quot;Viagem de férias em janeiro orçamento R$ 4.000&quot;, &quot;Presente surpresa aniversário&quot;, &quot;Reforma da varanda&quot;).
        </p>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <input
            type="text"
            className="input"
            style={{ flex: 1, minWidth: '240px' }}
            placeholder="Descreva seu projeto ou meta..."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={criando}>
            {criando ? 'Montando Espaço...' : '✨ Gerar Espaço'}
          </button>
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={usarE2EE}
            onChange={(e) => setUsarE2EE(e.target.checked)}
          />
          <span>
            🔒 <strong>Criptografar com Chave Zero-Knowledge E2EE (AES-256-GCM)</strong> — Nem o servidor nem o banco conseguem ler o conteúdo deste Espaço
          </span>
        </label>
      </form>

      {espacos.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--texto-secundario)', padding: '32px' }}>
          Nenhum Espaço criado neste modo ainda. Descreva uma ideia acima para o Muse montar!
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
          {espacos.map((sp) => {
            const data = decryptedMap[sp.id]
            const bloqueado = sp.criptografado_e2ee && !data
            return (
              <div
                key={sp.id}
                className="card"
                style={{ borderTop: `4px solid ${sp.cor_tema || '#10b981'}` }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                  <div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                      {sp.icone} {sp.titulo}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                      <span className="badge badge-primary" style={{ fontSize: '0.68rem' }}>
                        {sp.escopo === 'pessoal' ? '👤 Pessoal' : '🏠 Família'}
                      </span>
                      {sp.criptografado_e2ee && (
                        <span className="badge badge-success" style={{ fontSize: '0.68rem' }}>
                          🔒 E2EE Zero-Knowledge
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => excluirEspaco(sp.id)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                    title="Excluir Espaço"
                  >
                    🗑️
                  </button>
                </div>

                {bloqueado ? (
                  <div style={{ padding: '16px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)', fontSize: '0.82rem' }}>
                    🔒 Conteúdo blindado com AES-256-GCM (`enc:v1:`). Desbloqueie sua Chave Mestra na aba <strong>Privacidade</strong> ou <strong>Cofre</strong> para visualizar.
                  </div>
                ) : data ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {data.orcamento_meta > 0 && (
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--cor-sucesso)' }}>
                        💰 Meta de Orçamento: R$ {data.orcamento_meta.toFixed(2)}
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {data.checklist.map((item) => (
                        <label
                          key={item.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                            textDecoration: item.concluido ? 'line-through' : 'none',
                            opacity: item.concluido ? 0.65 : 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(item.concluido)}
                            onChange={() => toggleItemChecklist(sp, item.id)}
                          />
                          <span>{item.texto}</span>
                        </label>
                      ))}
                    </div>
                    {data.notas && (
                      <div style={{ fontSize: '0.78rem', color: 'var(--texto-secundario)', padding: '8px', backgroundColor: 'var(--bg-hover)', borderRadius: 'var(--raio-sm)' }}>
                        {data.notas}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

interface PrivacyPanelProps {
  familiaId: string
  usuarioId?: string | null
  escopo: MuseEscopo
  config: MuseFullConfig
  memorias: MuseMemoria[]
  auditoria: MuseAuditVerification | null
  onReload: () => Promise<void>
}

export function MusePrivacyPanel({
  familiaId,
  usuarioId,
  escopo,
  config,
  memorias,
  auditoria,
  onReload,
}: PrivacyPanelProps) {
  const { status, isConfigured, isUnlocked, setupVault, unlockVault, lockVault } = useVault()
  const [passphrase, setPassphrase] = useState('')
  const [modoIa, setModoIa] = useState(config.modo_ia_soberana)
  const [mascararPii, setMascararPii] = useState(config.mascarar_pii)
  const [exigirAprov, setExigirAprov] = useState(config.exigir_aprovacao_acoes)
  const [limiteFin, setLimiteFin] = useState(String(config.limite_aprovacao_financeira || 100))
  const [salvandoPol, setSalvandoPol] = useState(false)
  const [comprovanteShred, setComprovanteShred] = useState<string | null>(null)
  const [verificadoLocal, setVerificadoLocal] = useState<boolean | null>(null)

  useEffect(() => {
    setModoIa(config.modo_ia_soberana)
    setMascararPii(config.mascarar_pii)
    setExigirAprov(config.exigir_aprovacao_acoes)
    setLimiteFin(String(config.limite_aprovacao_financeira || 100))
  }, [config])

  const handleVaultSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!passphrase.trim()) return
    try {
      if (!isConfigured) {
        await setupVault(passphrase.trim(), true)
      } else {
        await unlockVault(passphrase.trim(), true)
      }
      setPassphrase('')
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Chave Mestra incorreta.')
    }
  }

  const salvarPoliticas = async (e: React.FormEvent) => {
    e.preventDefault()
    setSalvandoPol(true)
    try {
      await fetch('/api/muse/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familia_id: familiaId,
          usuario_id: usuarioId || null,
          modo_ia_soberana: modoIa,
          mascarar_pii: mascararPii,
          exigir_aprovacao_acoes: exigirAprov,
          limite_aprovacao_financeira: Number(limiteFin) || 100,
        }),
      })
      await onReload()
    } finally {
      setSalvandoPol(false)
    }
  }

  const esquecerMemoria = async (id: string) => {
    await fetch(
      `/api/muse/memories/${id}?familia_id=${familiaId}${usuarioId ? `&usuario_id=${usuarioId}` : ''}`,
      { method: 'DELETE' }
    )
    await onReload()
  }

  const executarCryptoShredding = async () => {
    const rotulo = escopo === 'pessoal' ? 'SEU MUSE PESSOAL' : 'MUSE DA FAMÍLIA'
    if (
      !confirm(
        `⚠️ AUTODESTRUIÇÃO CRIPTOGRÁFICA (${rotulo}): Isso irá rotacionar a chave do enclave e destruir permanentemente todas as memórias e conversas deste escopo (irrecuperável até em backups). Confirmar?`
      )
    ) {
      return
    }
    const res = await fetch('/api/muse/security/crypto-shred', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        familia_id: familiaId,
        usuario_id: usuarioId || null,
        alvo: escopo,
      }),
    })
    if (res.ok) {
      const data = await res.json()
      setComprovanteShred(data.comprovante_sha256 || null)
      await onReload()
    }
  }

  const validarCadeiaWebCrypto = async () => {
    if (!auditoria) return
    const ok = await verifyAuditChainLocally(familiaId, auditoria.eventos_recentes || [])
    setVerificadoLocal(ok)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Camada 1: Chave Mestra Zero-Knowledge */}
      <div className="card" style={{ borderLeft: '4px solid #6366f1' }}>
        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '6px' }}>
          🔐 Camada 1 — Chave Mestra Zero-Knowledge da Família (PBKDF2-310k + AES-256-GCM)
        </h3>
        <p style={{ fontSize: '0.82rem', color: 'var(--texto-secundario)', marginBottom: '12px' }}>
          Protege o Cofre, Wi-Fi e Espaços E2EE localmente no dispositivo. A senha mestra nunca é enviada ao servidor nem à IA.
        </p>
        {isUnlocked ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <span className="badge badge-success">🔓 Chave Zero-Knowledge Ativa na Memória desta Aba</span>
            <button type="button" className="btn btn-secondary" onClick={lockVault}>
              🔒 Trancar Chave Agora
            </button>
          </div>
        ) : (
          <form onSubmit={handleVaultSubmit} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="password"
              className="input"
              style={{ flex: 1, minWidth: '220px' }}
              placeholder={
                status === 'unconfigured'
                  ? 'Crie a Frase/Senha Mestra Criptográfica da Família...'
                  : 'Digite a Frase/Senha Mestra para desbloquear...'
              }
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">
              {status === 'unconfigured' ? '🛡️ Ativar Criptografia E2EE' : '🔓 Desbloquear'}
            </button>
          </form>
        )}
      </div>

      {/* Camada 2: Motor IA Soberana & Guardrails */}
      <form onSubmit={salvarPoliticas} className="card" style={{ borderLeft: '4px solid #10b981' }}>
        <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '10px' }}>
          🧠 Camada 2 — Enclave do Agente, Motor de IA Soberana & Guardrails
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '14px' }}>
          <div>
            <label className="form-label">Motor de Inteligência Artificial</label>
            <select
              className="input"
              value={modoIa}
              onChange={(e) => setModoIa(e.target.value as MuseFullConfig['modo_ia_soberana'])}
            >
              <option value="local_ollama">🏠 100% Soberano Local (RTX 5060 Ollama qwen3:8b — Zero Nuvem)</option>
              <option value="hibrido_blindado">🛡️ Híbrido Blindado (PII Shield Anti-CPF/Cartão + Fallback Local)</option>
            </select>
          </div>
          <div>
            <label className="form-label">Teto p/ Alerta Alto de Aprovação (R$)</label>
            <input
              type="number"
              className="input"
              value={limiteFin}
              onChange={(e) => setLimiteFin(e.target.value)}
            />
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px', fontSize: '0.85rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" checked={mascararPii} onChange={(e) => setMascararPii(e.target.checked)} />
            <span>🕵️ Mascarar automaticamente CPFs, Cartões, PIX e Senhas antes de consultas externas (PII Shield)</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input type="checkbox" checked={exigirAprov} onChange={(e) => setExigirAprov(e.target.checked)} />
            <span>✅ Exigir aprovação humana antes de lançamentos financeiros (Filhos sempre exigem aprovação dos Pais)</span>
          </label>
        </div>
        <button type="submit" className="btn btn-primary" disabled={salvandoPol}>
          {salvandoPol ? 'Salvando...' : '💾 Salvar Políticas de Privacidade'}
        </button>
      </form>

      {/* Memórias & Crypto-Shredding */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              🧠 Memórias Criptografadas ({escopo === 'pessoal' ? '👤 Meu Muse Pessoal' : '🏠 Muse da Casa'})
            </h3>
            <p style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)' }}>
              Ao contrário do Muse da Meta, aqui você vê tudo o que o agente sabe e apaga fisicamente com prova SHA-256.
            </p>
          </div>
          <button
            type="button"
            onClick={executarCryptoShredding}
            className="btn"
            style={{ backgroundColor: 'var(--cor-perigo)', color: '#fff', fontSize: '0.8rem' }}
          >
            🔥 Autodestruição Criptográfica ({escopo === 'pessoal' ? 'Pessoal' : 'Família'})
          </button>
        </div>

        {comprovanteShred && (
          <div style={{ padding: '10px 14px', marginBottom: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--cor-sucesso-suave)', fontSize: '0.78rem', fontFamily: 'monospace', wordBreak: 'break-all' }}>
            ✅ Crypto-Shredding concluído! Comprovante SHA-256: {comprovanteShred}
          </div>
        )}

        {memorias.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--texto-secundario)', padding: '12px 0' }}>
            Nenhuma memória armazenada neste escopo.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {memorias.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 12px',
                  borderRadius: 'var(--raio-md)',
                  backgroundColor: 'var(--bg-hover)',
                  gap: '10px',
                }}
              >
                <div style={{ fontSize: '0.85rem' }}>
                  <span className="badge badge-primary" style={{ marginRight: '8px', fontSize: '0.68rem' }}>
                    {m.categoria}
                  </span>
                  {m.conteudo}
                </div>
                <button
                  type="button"
                  onClick={() => esquecerMemoria(m.id)}
                  className="btn btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                >
                  🗑️ Esquecer
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trilha Hash-Chain SHA-256 */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              ⛓️ Trilha de Auditoria Imutável (Hash-Chain SHA-256)
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--texto-secundario)' }}>
              Total de blocos: {auditoria?.total_eventos ?? 0} • Integridade servidor:{' '}
              <strong>{auditoria?.integra !== false ? '✅ Íntegra' : '❌ Adulterada'}</strong>
              {verificadoLocal !== null && (
                <> • WebCrypto Local: <strong>{verificadoLocal ? '✅ Provado Matematicamente' : '❌ Divergente'}</strong></>
              )}
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={validarCadeiaWebCrypto} style={{ fontSize: '0.8rem' }}>
            🔍 Revalidar Hashes no Meu Navegador
          </button>
        </div>
        {auditoria?.eventos_recentes && auditoria.eventos_recentes.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '220px', overflowY: 'auto' }}>
            {auditoria.eventos_recentes.slice(0, 8).map((ev) => (
              <div
                key={ev.id}
                style={{ fontSize: '0.76rem', padding: '8px 10px', backgroundColor: 'var(--bg-hover)', borderRadius: 'var(--raio-sm)', fontFamily: 'monospace' }}
              >
                <strong>[{ev.evento}]</strong> {ev.resumo}
                <div style={{ color: 'var(--texto-secundario)', fontSize: '0.68rem', marginTop: '2px' }}>
                  SHA256: {ev.hash_atual.slice(0, 28)}...
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
