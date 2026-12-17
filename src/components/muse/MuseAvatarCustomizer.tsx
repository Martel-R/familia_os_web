'use client'

import React, { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import styles from './muse.module.css'
import {
  MuseAvatar,
  MuseAvatarConfig,
  MuseAvatarState,
  MuseAcessorio,
  MuseEscopo,
  MuseEspecie,
  MuseExpressao,
  MuseOlhos,
  normalizeAvatarConfig,
} from './MuseAvatar'

interface EspecieItem {
  id: MuseEspecie
  titulo: string
  subtitulo: string
}

const ESPECIES: EspecieItem[] = [
  { id: 'corujinha', titulo: 'Corujinha', subtitulo: 'Sábia & Acolhedora' },
  { id: 'raposinha', titulo: 'Raposinha', subtitulo: 'Esperta & Ágil' },
  { id: 'robozinho', titulo: 'Robozinho', subtitulo: 'Astro Futurista' },
  { id: 'gatinho', titulo: 'Gatinho', subtitulo: 'Carinhoso & Zen' },
  { id: 'fantasminha', titulo: 'Fantasminha', subtitulo: 'Guardião Luminoso' },
  { id: 'orbe_magico', titulo: 'Orbe Mágico', subtitulo: 'Cristal Vivo' },
]

const OLHOS_OPCOES: { id: MuseOlhos; rotulo: string }[] = [
  { id: 'fofos_brilhantes', rotulo: '✨ Fofos Brilhantes (Kawaii)' },
  { id: 'felizes', rotulo: '😊 Felizes (^ ^)' },
  { id: 'inteligentes', rotulo: '🧐 Inteligentes' },
  { id: 'estrelinhas', rotulo: '★ Estrelinhas Mágicas' },
]

const ACESSORIOS_OPCOES: { id: MuseAcessorio; rotulo: string }[] = [
  { id: 'nenhum', rotulo: '🌿 Nenhum' },
  { id: 'oculos_nerd', rotulo: '👓 Óculos Nerd' },
  { id: 'fones_ouvido', rotulo: '🎧 Fones de Ouvido' },
  { id: 'coroa', rotulo: '👑 Coroa Real' },
  { id: 'chapeu_mago', rotulo: '🧙 Chapéu de Mago' },
  { id: 'lacinho', rotulo: '🎀 Lacinho Fofo' },
  { id: 'antena_luminosa', rotulo: '📡 Antena Luminosa' },
]

const EXPRESSOES_OPCOES: { id: MuseExpressao; rotulo: string }[] = [
  { id: 'sorridente', rotulo: '😄 Sorridente' },
  { id: 'curioso', rotulo: '😮 Curioso' },
  { id: 'zen', rotulo: '😌 Zen & Sereno' },
  { id: 'animado', rotulo: '🤩 Super Animado' },
]

const PALETA_CORES = [
  '#10b981',
  '#6366f1',
  '#ec4899',
  '#f59e0b',
  '#3b82f6',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
  '#f97316',
  '#06b6d4',
]

const VOZES_PADRAO = [
  { id: 'pt-BR-Francisca', rotulo: '🇧🇷 Francisca (Feminina Suave)' },
  { id: 'pt-BR-Thalita', rotulo: '🇧🇷 Thalita (Feminina Jovem)' },
  { id: 'pt-BR-Antonio', rotulo: '🇧🇷 Antonio (Masculina Calma)' },
]

const PERSONALIDADES = [
  { id: 'estrategista_acolhedor', rotulo: '💚 Estrategista Acolhedor da Família' },
  { id: 'mentor_divertido', rotulo: '🌟 Mentor Divertido & Motivador' },
  { id: 'guardiao_minimalista', rotulo: '🛡️ Guardião Direto & Objetivo' },
  { id: 'conselheiro_financeiro', rotulo: '📊 Conselheiro Financeiro Prudente' },
]

interface MuseAvatarCustomizerProps {
  escopo: MuseEscopo
  familiaId: string
  usuarioId?: string | null
  usuarioNome?: string
  initialAvatarConfig?: Partial<MuseAvatarConfig> | null
  initialNome?: string
  initialVoz?: string
  initialPersonalidade?: string
  onSaved?: (dados: {
    escopo: MuseEscopo
    avatarConfig: MuseAvatarConfig
    nome: string
    voz: string
    personalidade: string
  }) => void
}

export function MuseAvatarCustomizer({
  escopo,
  familiaId,
  usuarioId,
  usuarioNome,
  initialAvatarConfig,
  initialNome,
  initialVoz,
  initialPersonalidade,
  onSaved,
}: MuseAvatarCustomizerProps) {
  const [config, setConfig] = useState<MuseAvatarConfig>(() =>
    normalizeAvatarConfig(initialAvatarConfig, escopo)
  )
  const [nome, setNome] = useState<string>(
    initialNome || (escopo === 'pessoal' ? 'Meu Muse' : 'Muse Familiar')
  )
  const [voz, setVoz] = useState<string>(initialVoz || 'pt-BR-Francisca')
  const [personalidade, setPersonalidade] = useState<string>(
    initialPersonalidade || 'estrategista_acolhedor'
  )
  const [previewState, setPreviewState] = useState<MuseAvatarState>('idle')
  const [vozesNavegador, setVozesNavegador] = useState<string[]>([])
  const [salvando, setSalvando] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    setConfig(normalizeAvatarConfig(initialAvatarConfig, escopo))
    setNome(initialNome || (escopo === 'pessoal' ? 'Meu Muse' : 'Muse Familiar'))
    setVoz(initialVoz || 'pt-BR-Francisca')
    setPersonalidade(initialPersonalidade || 'estrategista_acolhedor')
    setFeedback(null)
  }, [
    escopo,
    initialAvatarConfig,
    initialNome,
    initialVoz,
    initialPersonalidade,
  ])

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    const atualizarVozes = () => {
      const lista = window.speechSynthesis
        .getVoices()
        .filter((v) => v.lang.toLowerCase().startsWith('pt'))
        .map((v) => v.name)
      setVozesNavegador(Array.from(new Set(lista)))
    }
    atualizarVozes()
    window.speechSynthesis.onvoiceschanged = atualizarVozes
    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = null
      }
    }
  }, [])

  const testarVozAoVivo = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setPreviewState('celebrating')
      setTimeout(() => setPreviewState('idle'), 2000)
      return
    }
    window.speechSynthesis.cancel()
    const frase =
      escopo === 'pessoal'
        ? `Olá${usuarioNome ? `, ${usuarioNome.split(' ')[0]}` : ''}! Eu sou ${nome}, seu Muse pessoal blindado!`
        : `Olá família! Eu sou ${nome}, o guardião inteligente da nossa casa!`
    const utter = new SpeechSynthesisUtterance(frase)
    utter.lang = 'pt-BR'
    utter.rate = 1.05
    const vozes = window.speechSynthesis.getVoices()
    const vozEscolhida =
      vozes.find((v) => v.name === voz) ||
      vozes.find(
        (v) =>
          v.lang.toLowerCase().startsWith('pt') &&
          v.name.toLowerCase().includes(voz.split('-').pop()?.toLowerCase() || '')
      ) ||
      vozes.find((v) => v.lang.toLowerCase().startsWith('pt'))
    if (vozEscolhida) utter.voice = vozEscolhida

    utter.onstart = () => setPreviewState('speaking')
    utter.onend = () => {
      setPreviewState('celebrating')
      setTimeout(() => setPreviewState('idle'), 1500)
    }
    utter.onerror = () => setPreviewState('idle')
    window.speechSynthesis.speak(utter)
  }

  const gerarAleatorioFofo = () => {
    const rand = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]
    const cor1 = rand(PALETA_CORES)
    const outrasCores = PALETA_CORES.filter((c) => c !== cor1)
    const cor2 = rand(outrasCores)
    setConfig({
      especie: rand(ESPECIES).id,
      corPrincipal: cor1,
      corSecundaria: cor2,
      olhos: rand(OLHOS_OPCOES).id,
      acessorio: rand(ACESSORIOS_OPCOES).id,
      expressaoPadrao: rand(EXPRESSOES_OPCOES).id,
    })
    setPreviewState('celebrating')
    setTimeout(() => setPreviewState('idle'), 1400)
  }

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (salvando) return
    setSalvando(true)
    setFeedback(null)

    try {
      const nomeLimpo =
        nome.trim() || (escopo === 'pessoal' ? 'Meu Muse' : 'Muse Familiar')

      const payloadApi =
        escopo === 'pessoal'
          ? {
              familia_id: familiaId,
              usuario_id: usuarioId,
              escopo: 'pessoal',
              nome_muse_pessoal: nomeLimpo,
              voz_muse_pessoal: voz,
              avatar_muse_pessoal: config,
            }
          : {
              familia_id: familiaId,
              escopo: 'familia',
              nome_agente: nomeLimpo,
              voz_preferida: voz,
              personalidade_agente: personalidade,
              avatar_estilo: config.especie,
              avatar_config: config,
            }

      let salvouApi = false
      try {
        const res = await fetch('/api/muse/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payloadApi),
        })
        if (res.ok) salvouApi = true
      } catch {
        salvouApi = false
      }

      if (escopo === 'pessoal' && usuarioId) {
        const { error } = await supabase
          .from('usuarios')
          .update({
            nome_muse_pessoal: nomeLimpo,
            voz_muse_pessoal: voz,
            avatar_muse_pessoal: config,
          })
          .eq('id', usuarioId)
        if (!salvouApi && error) throw error
      } else {
        const { error } = await supabase.from('seguranca_criptografia').upsert(
          {
            familia_id: familiaId,
            nome_agente: nomeLimpo,
            voz_preferida: voz,
            personalidade_agente: personalidade,
            avatar_estilo: config.especie,
            avatar_config: config,
            atualizado_em: new Date().toISOString(),
          },
          { onConflict: 'familia_id' }
        )
        if (!salvouApi && error) throw error
      }

      try {
        const storageKey =
          escopo === 'pessoal'
            ? `muse_avatar_pessoal:${familiaId}:${usuarioId || 'anon'}`
            : `muse_avatar_familia:${familiaId}`
        localStorage.setItem(
          storageKey,
          JSON.stringify({ config, nome: nomeLimpo, voz, personalidade })
        )
        window.dispatchEvent(new CustomEvent('muse-config-updated'))
      } catch {}

      setPreviewState('celebrating')
      setTimeout(() => setPreviewState('idle'), 1800)

      setFeedback(
        escopo === 'pessoal'
          ? `✨ Mascote do seu Muse Pessoal ("${nomeLimpo}") salvo com sucesso!`
          : `🏠 Mascote do Muse da Casa ("${nomeLimpo}") salvo para toda a família!`
      )

      onSaved?.({
        escopo,
        avatarConfig: config,
        nome: nomeLimpo,
        voz,
        personalidade,
      })
    } catch (err: unknown) {
      setFeedback(
        '❌ Erro ao salvar personalização: ' +
          (err instanceof Error ? err.message : 'Falha inesperada')
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={handleSalvar} className={styles.customizerGrid}>
      {/* Palco de Preview Ao Vivo */}
      <div className={styles.previewStage}>
        <span
          className={`badge ${escopo === 'pessoal' ? 'badge-primary' : 'badge-success'}`}
          style={{ fontSize: '0.75rem', padding: '4px 12px' }}
        >
          {escopo === 'pessoal'
            ? '👤 Customizando Meu Muse Pessoal 🔒'
            : '🏠 Customizando Muse da Casa (Família)'}
        </span>

        <MuseAvatar
          config={config}
          state={previewState}
          size={205}
          escopo={escopo}
        />

        <div>
          <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>
            {nome || (escopo === 'pessoal' ? 'Meu Muse' : 'Muse Familiar')}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--texto-secundario)', marginTop: '2px' }}>
            Clique abaixo para testar as reações vivas!
          </div>
        </div>

        <div className={styles.reactionBar}>
          {(
            [
              { id: 'idle', label: '😊 Calmo' },
              { id: 'listening', label: '🎙️ Ouvindo' },
              { id: 'thinking', label: '🧠 Pensando' },
              { id: 'speaking', label: '🗣️ Falando' },
              { id: 'celebrating', label: '🎉 Comemorando' },
            ] as { id: MuseAvatarState; label: string }[]
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setPreviewState(r.id)}
              className={`${styles.reactionChip} ${
                previewState === r.id ? styles.reactionChipActive : ''
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '8px', width: '100%', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={testarVozAoVivo}
            className="btn btn-secondary"
            style={{ flex: 1, fontSize: '0.8rem' }}
          >
            🔊 Testar Voz
          </button>
          <button
            type="button"
            onClick={gerarAleatorioFofo}
            className="btn btn-secondary"
            style={{ flex: 1, fontSize: '0.8rem' }}
          >
            🎲 Surpreenda-me
          </button>
        </div>
      </div>

      {/* Controles de Personalização */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
        {escopo === 'pessoal' && !usuarioId && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--raio-md)',
              backgroundColor: 'var(--cor-alerta-suave)',
              color: 'var(--cor-alerta)',
              fontSize: '0.82rem',
            }}
          >
            ⚠️ Seu perfil individual ainda não está vinculado em <code>usuarios</code>. As alterações serão aplicadas localmente e sincronizadas assim que seu membro estiver ativo.
          </div>
        )}

        {/* 1. Nome, Voz e Personalidade */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: '14px',
          }}
        >
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">
              {escopo === 'pessoal' ? 'Nome do seu Muse Pessoal' : 'Nome do Muse da Casa'}
            </label>
            <input
              type="text"
              className="input"
              maxLength={80}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder={escopo === 'pessoal' ? 'Ex: Lumi, Kitsune, Meu Muse' : 'Ex: Corujinha Martel'}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Voz Preferida (PT-BR)</label>
            <select
              className="input"
              value={voz}
              onChange={(e) => setVoz(e.target.value)}
            >
              {VOZES_PADRAO.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.rotulo}
                </option>
              ))}
              {vozesNavegador.map((vName) => (
                <option key={vName} value={vName}>
                  🎙️ {vName}
                </option>
              ))}
            </select>
          </div>

          {escopo === 'familia' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Personalidade da Casa</label>
              <select
                className="input"
                value={personalidade}
                onChange={(e) => setPersonalidade(e.target.value)}
              >
                {PERSONALIDADES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.rotulo}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 2. Seletor Visual das 6 Espécies Fofinhas */}
        <div>
          <label className="form-label" style={{ display: 'block', marginBottom: '10px' }}>
            Espécie do Mascote (6 Espécies Vivas)
          </label>
          <div className={styles.speciesGrid}>
            {ESPECIES.map((esp) => {
              const ativo = config.especie === esp.id
              return (
                <button
                  key={esp.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, especie: esp.id }))}
                  className={`${styles.optionCard} ${ativo ? styles.optionCardActive : ''}`}
                >
                  <MuseAvatar
                    config={{ ...config, especie: esp.id }}
                    state="idle"
                    size={64}
                    escopo={escopo}
                  />
                  <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>{esp.titulo}</span>
                  <span style={{ fontSize: '0.7rem', color: 'var(--texto-secundario)' }}>
                    {esp.subtitulo}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 3. Cores Principal e Secundária */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '18px',
          }}
        >
          <div>
            <label className="form-label" style={{ display: 'block', marginBottom: '8px' }}>
              Cor Principal
            </label>
            <div className={styles.colorSwatchRow}>
              {PALETA_CORES.map((cor) => (
                <button
                  key={`p-${cor}`}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, corPrincipal: cor }))}
                  className={`${styles.colorSwatch} ${
                    config.corPrincipal.toLowerCase() === cor.toLowerCase()
                      ? styles.colorSwatchActive
                      : ''
                  }`}
                  style={{ backgroundColor: cor }}
                  title={cor}
                />
              ))}
              <input
                type="color"
                value={config.corPrincipal}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, corPrincipal: e.target.value }))
                }
                style={{
                  width: '34px',
                  height: '34px',
                  border: '1px solid var(--borda)',
                  borderRadius: '8px',
                  padding: '2px',
                  cursor: 'pointer',
                  backgroundColor: 'var(--bg-card)',
                }}
                title="Escolher qualquer cor personalizada"
              />
            </div>
          </div>

          <div>
            <label className="form-label" style={{ display: 'block', marginBottom: '8px' }}>
              Cor Secundária & Detalhes
            </label>
            <div className={styles.colorSwatchRow}>
              {PALETA_CORES.map((cor) => (
                <button
                  key={`s-${cor}`}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, corSecundaria: cor }))}
                  className={`${styles.colorSwatch} ${
                    config.corSecundaria.toLowerCase() === cor.toLowerCase()
                      ? styles.colorSwatchActive
                      : ''
                  }`}
                  style={{ backgroundColor: cor }}
                  title={cor}
                />
              ))}
              <input
                type="color"
                value={config.corSecundaria}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, corSecundaria: e.target.value }))
                }
                style={{
                  width: '34px',
                  height: '34px',
                  border: '1px solid var(--borda)',
                  borderRadius: '8px',
                  padding: '2px',
                  cursor: 'pointer',
                  backgroundColor: 'var(--bg-card)',
                }}
                title="Escolher cor secundária personalizada"
              />
            </div>
          </div>
        </div>

        {/* 4. Olhinhos */}
        <div>
          <label className="form-label" style={{ display: 'block', marginBottom: '8px' }}>
            Estilo dos Olhinhos
          </label>
          <div className={styles.pillGrid}>
            {OLHOS_OPCOES.map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, olhos: op.id }))}
                className={`${styles.pillBtn} ${
                  config.olhos === op.id ? styles.pillBtnActive : ''
                }`}
              >
                {op.rotulo}
              </button>
            ))}
          </div>
        </div>

        {/* 5. Acessórios */}
        <div>
          <label className="form-label" style={{ display: 'block', marginBottom: '8px' }}>
            Acessório Fofo
          </label>
          <div className={styles.pillGrid}>
            {ACESSORIOS_OPCOES.map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, acessorio: op.id }))}
                className={`${styles.pillBtn} ${
                  config.acessorio === op.id ? styles.pillBtnActive : ''
                }`}
              >
                {op.rotulo}
              </button>
            ))}
          </div>
        </div>

        {/* 6. Expressão Padrão */}
        <div>
          <label className="form-label" style={{ display: 'block', marginBottom: '8px' }}>
            Expressão Padrão
          </label>
          <div className={styles.pillGrid}>
            {EXPRESSOES_OPCOES.map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() =>
                  setConfig((prev) => ({ ...prev, expressaoPadrao: op.id }))
                }
                className={`${styles.pillBtn} ${
                  config.expressaoPadrao === op.id ? styles.pillBtnActive : ''
                }`}
              >
                {op.rotulo}
              </button>
            ))}
          </div>
        </div>

        {feedback && (
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 'var(--raio-md)',
              backgroundColor: feedback.startsWith('❌')
                ? 'var(--cor-perigo-suave)'
                : 'var(--cor-sucesso-suave)',
              color: feedback.startsWith('❌')
                ? 'var(--cor-perigo)'
                : 'var(--cor-sucesso)',
              fontSize: '0.85rem',
              fontWeight: 600,
            }}
          >
            {feedback}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', paddingTop: '6px' }}>
          <button type="submit" className="btn btn-primary" disabled={salvando}>
            {salvando
              ? 'Salvando Mascote...'
              : escopo === 'pessoal'
              ? '💾 Salvar Meu Muse Pessoal'
              : '💾 Salvar Muse da Casa'}
          </button>
        </div>
      </div>
    </form>
  )
}
