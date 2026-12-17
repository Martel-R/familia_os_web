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
      alert('Ative ou abra a Senha de Proteção da Família na aba Privacidade ou no Cofre antes de criar um projeto com senha extra.')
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
      if (!res.ok) throw new Error('Falha ao criar Espaço Inteligente')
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
    if (!confirm('Deseja excluir este projeto?')) return
    await fetch(`/api/muse/spaces/${id}?familia_id=${familiaId}`, { method: 'DELETE' })
    await onReload()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <form
        onSubmit={handleCriarEspaco}
        className="card"
        style={{
          background:
            escopo === 'pessoal'
              ? 'linear-gradient(135deg, #ffffff 0%, #eef2ff 100%)'
              : 'linear-gradient(135deg, #ffffff 0%, #ecfdf5 100%)',
          borderColor: escopo === 'pessoal' ? '#c7d2fe' : '#a7f3d0',
        }}
      >
        <h3 style={{ fontSize: '1.12rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
          ✨ Criar Novo Projeto ou Plano ({escopo === 'pessoal' ? 'Só para você 🔒' : 'Família & Casa 🏠'})
        </h3>
        <p style={{ fontSize: '0.88rem', color: '#475569', marginBottom: '14px' }}>
          Conte sua ideia em uma frase simples (ex: &quot;Viagem de férias em janeiro com orçamento de R$ 4.000&quot;, &quot;Festa de aniversário&quot; ou &quot;Organizar reforma da varanda&quot;).
        </p>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <input
            type="text"
            className="input"
            style={{ flex: 1, minWidth: '240px', backgroundColor: '#ffffff' }}
            placeholder="Qual plano ou projeto vamos organizar?"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            required
          />
          <button
            type="submit"
            className={`btn ${escopo === 'pessoal' ? 'btn-primary' : 'btn-emerald'}`}
            disabled={criando}
          >
            {criando ? 'Montando...' : '✨ Criar Projeto'}
          </button>
        </div>
        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.84rem',
            color: '#475569',
            cursor: 'pointer',
          }}
        >
          <input
            type="checkbox"
            checked={usarE2EE}
            onChange={(e) => setUsarE2EE(e.target.checked)}
          />
          <span>
            🔒 <strong>Proteger com a senha extra do Cofre</strong> — Só pode ser lido quando o cofre estiver aberto neste aparelho
          </span>
        </label>
      </form>

      {espacos.length === 0 ? (
        <div
          className="card"
          style={{ textAlign: 'center', color: '#475569', padding: '36px 24px' }}
        >
          Ainda não há projetos por aqui. Escreva uma ideia acima para a Ev montar uma lista prática para você!
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px' }}>
          {espacos.map((sp) => {
            const data = decryptedMap[sp.id]
            const bloqueado = sp.criptografado_e2ee && !data
            return (
              <div
                key={sp.id}
                className="card"
                style={{ borderTop: `4px solid ${sp.cor_tema || '#059669'}` }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                  <div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                      {sp.icone} {sp.titulo}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                      <span
                        className={`badge ${sp.escopo === 'pessoal' ? 'badge-primary' : 'badge-success'}`}
                        style={{ fontSize: '0.7rem' }}
                      >
                        {sp.escopo === 'pessoal' ? '👤 Pessoal' : '🏠 Família'}
                      </span>
                      {sp.criptografado_e2ee && (
                        <span className="badge badge-success" style={{ fontSize: '0.7rem' }}>
                          🔒 Protegido com senha
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => excluirEspaco(sp.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      padding: '4px',
                      opacity: 0.7,
                    }}
                    title="Excluir Projeto"
                  >
                    🗑️
                  </button>
                </div>

                {bloqueado ? (
                  <div
                    style={{
                      padding: '16px',
                      borderRadius: '14px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      color: '#475569',
                      fontSize: '0.84rem',
                      lineHeight: 1.45,
                    }}
                  >
                    🔒 Este projeto está protegido com senha. Abra o seu cofre na aba <strong>Privacidade &amp; Memórias</strong> ou em <strong>Cofre de Senhas</strong> para visualizar.
                  </div>
                ) : data ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {data.orcamento_meta > 0 && (
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          alignSelf: 'flex-start',
                          padding: '5px 12px',
                          borderRadius: '9999px',
                          backgroundColor: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: '#047857',
                        }}
                      >
                        💰 Meta prevista: R$ {data.orcamento_meta.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {data.checklist.map((item) => (
                        <label
                          key={item.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '8px 10px',
                            borderRadius: '12px',
                            backgroundColor: item.concluido ? '#f8fafc' : '#ffffff',
                            border: '1px solid #f1f5f9',
                            fontSize: '0.86rem',
                            color: item.concluido ? '#64748b' : '#0f172a',
                            cursor: 'pointer',
                            textDecoration: item.concluido ? 'line-through' : 'none',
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
                      <div
                        style={{
                          fontSize: '0.8rem',
                          color: '#475569',
                          padding: '10px 12px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                        }}
                      >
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
  onClearLocalHistory?: () => void
}

export function MusePrivacyPanel({
  familiaId,
  usuarioId,
  escopo,
  config,
  memorias,
  auditoria,
  onReload,
  onClearLocalHistory,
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
    const rotulo = escopo === 'pessoal' ? 'seu espaço pessoal' : 'a Ev da casa'
    if (
      !confirm(
        `Deseja apagar permanentemente todas as lembranças e conversas salvas em ${rotulo}? Essa ação não pode ser desfeita.`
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
      setComprovanteShred(data.comprovante_sha256 || 'concluido')
      onClearLocalHistory?.()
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
      {/* 1. Senha de Proteção Extra */}
      <div className="card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
          🔐 Senha de Proteção do Cofre Familiar
        </h3>
        <p style={{ fontSize: '0.88rem', color: '#475569', marginBottom: '14px' }}>
          Protege senhas, Wi-Fi e projetos particulares diretamente no seu aparelho. Essa senha fica só com vocês.
        </p>
        {isUnlocked ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <span className="badge badge-success">🔓 Cofre aberto nesta sessão</span>
            <button type="button" className="btn btn-secondary" onClick={lockVault}>
              🔒 Fechar Cofre Agora
            </button>
          </div>
        ) : (
          <form onSubmit={handleVaultSubmit} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="password"
              className="input"
              style={{ flex: 1, minWidth: '220px', backgroundColor: '#f8fafc' }}
              placeholder={
                status === 'unconfigured'
                  ? 'Crie uma senha para proteger o cofre da família...'
                  : 'Digite a senha do cofre para abrir...'
              }
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">
              {status === 'unconfigured' ? '✨ Criar Senha do Cofre' : '🔓 Abrir Cofre'}
            </button>
          </form>
        )}
      </div>

      {/* 2. Cuidados e Preferências da Ev */}
      <form onSubmit={salvarPoliticas} className="card">
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a', marginBottom: '12px' }}>
          ⚙️ Como a Ev Cuida dos Dados da Família
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '16px' }}>
          <div>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px' }}>
              Modo de Resposta da Ev
            </label>
            <select
              className="input"
              style={{ backgroundColor: '#f8fafc' }}
              value={modoIa}
              onChange={(e) => setModoIa(e.target.value as MuseFullConfig['modo_ia_soberana'])}
            >
              <option value="hibrido_blindado">✨ Inteligente &amp; Protegido (Recomendado)</option>
              <option value="local_ollama">🏠 Somente Servidor de Casa (Sem internet externa)</option>
            </select>
          </div>
          <div>
            <label className="form-label" style={{ display: 'block', marginBottom: '6px' }}>
              Avisar antes de gastos acima de (R$)
            </label>
            <input
              type="number"
              className="input"
              style={{ backgroundColor: '#f8fafc' }}
              value={limiteFin}
              onChange={(e) => setLimiteFin(e.target.value)}
            />
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '16px', fontSize: '0.88rem', color: '#334155' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input type="checkbox" checked={mascararPii} onChange={(e) => setMascararPii(e.target.checked)} />
            <span>🛡️ Ocultar documentos, cartões, chaves PIX e senhas automaticamente</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input type="checkbox" checked={exigirAprov} onChange={(e) => setExigirAprov(e.target.checked)} />
            <span>✅ Pedir minha confirmação antes de lançar despesas (pedidos de filhos sempre pedem confirmação)</span>
          </label>
        </div>
        <button type="submit" className="btn btn-emerald" disabled={salvandoPol}>
          {salvandoPol ? 'Salvando...' : '💾 Salvar Preferências'}
        </button>
      </form>

      {/* 3. Memórias da Ev */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
              💭 Lembranças da Ev ({escopo === 'pessoal' ? '👤 Pessoal' : '🏠 Casa & Família'})
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#475569', marginTop: '2px' }}>
              Você tem controle total sobre o que a Ev lembra e pode apagar qualquer item quando quiser.
            </p>
          </div>
          <button
            type="button"
            onClick={executarCryptoShredding}
            className="btn btn-danger"
            style={{ fontSize: '0.82rem' }}
          >
            🗑️ Apagar Todas as Lembranças ({escopo === 'pessoal' ? 'Pessoal' : 'Família'})
          </button>
        </div>

        {comprovanteShred && (
          <div
            style={{
              padding: '12px 16px',
              marginBottom: '14px',
              borderRadius: '14px',
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#047857',
              fontSize: '0.84rem',
              fontWeight: 600,
            }}
          >
            ✅ Pronto! Todas as lembranças e conversas deste espaço foram apagadas com segurança.
          </div>
        )}

        {memorias.length === 0 ? (
          <div
            style={{
              fontSize: '0.88rem',
              color: '#475569',
              padding: '24px 16px',
              textAlign: 'center',
              backgroundColor: '#f8fafc',
              borderRadius: '16px',
              border: '1px solid #e2e8f0',
            }}
          >
            Nenhuma lembrança guardada neste espaço ainda.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {memorias.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 14px',
                  borderRadius: '14px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  gap: '12px',
                }}
              >
                <div style={{ fontSize: '0.88rem', color: '#0f172a' }}>
                  <span
                    className={`badge ${escopo === 'pessoal' ? 'badge-primary' : 'badge-success'}`}
                    style={{ marginRight: '8px', fontSize: '0.7rem' }}
                  >
                    {m.categoria}
                  </span>
                  {m.conteudo}
                </div>
                <button
                  type="button"
                  onClick={() => esquecerMemoria(m.id)}
                  className="btn btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  Esquecer
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Registro de Atividades & Segurança */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
          <div>
            <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: '#0f172a' }}>
              📜 Registro de Segurança das Ações
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#475569', marginTop: '2px' }}>
              Registros protegidos: {auditoria?.total_eventos ?? 0} • Status:{' '}
              <strong style={{ color: auditoria?.integra !== false ? '#047857' : '#dc2626' }}>
                {auditoria?.integra !== false ? '✅ Tudo seguro' : '⚠️ Verificar'}
              </strong>
              {verificadoLocal !== null && (
                <>
                  {' '}• Verificação local:{' '}
                  <strong style={{ color: verificadoLocal ? '#047857' : '#dc2626' }}>
                    {verificadoLocal ? '✅ Confirmado' : '⚠️ Divergente'}
                  </strong>
                </>
              )}
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={validarCadeiaWebCrypto} style={{ fontSize: '0.82rem' }}>
            🔍 Verificar Segurança
          </button>
        </div>
        {auditoria?.eventos_recentes && auditoria.eventos_recentes.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
            {auditoria.eventos_recentes.slice(0, 8).map((ev) => (
              <div
                key={ev.id}
                style={{
                  fontSize: '0.82rem',
                  padding: '10px 14px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  color: '#334155',
                }}
              >
                <strong style={{ color: '#0f172a' }}>{ev.evento}</strong> — {ev.resumo}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
