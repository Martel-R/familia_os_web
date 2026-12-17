'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useFamilia, DEFAULT_FAMILIA_ID } from '@/lib/tenant/FamiliaContext'
import { useVault } from '@/lib/crypto/VaultContext'
import { isEncryptedE2EE } from '@/lib/crypto/e2ee'

interface Credencial {
  id: string
  titulo: string
  login_usuario: string
  nivel: 'compartilhado' | 'master'
  senha_criptografada: string
  notas_seguras?: string | null
  url_acesso?: string | null
  versao_criptografia?: string | null
}

interface WifiFamiliar {
  id?: string
  apelido?: string
  nomeRedeSsid: string
  senhaRede: string
  tipoSeguranca: string
  ehRedeVisitantes: boolean
}

interface WifiConfigPayload {
  nomeRedeSsid?: string
  senhaRede?: string
  tipoSeguranca?: string
  ehRedeVisitantes?: boolean
  redes?: WifiFamiliar[]
}

export default function CofrePage() {
  const { familiaId, familia } = useFamilia()
  const {
    status: vaultStatus,
    isUnlocked,
    isConfigured,
    iteracoes,
    setupVault,
    unlockVault,
    lockVault,
    encryptText,
    decryptText,
  } = useVault()

  const wifiConfigKey =
    !familiaId || familiaId === DEFAULT_FAMILIA_ID
      ? 'WIFI_PRINCIPAL'
      : `WIFI_PRINCIPAL:${familiaId}`

  const [credenciais, setCredenciais] = useState<Credencial[]>([])
  const [redesWifi, setRedesWifi] = useState<WifiFamiliar[]>([])
  const [visibilidade, setVisibilidade] = useState<Record<string, boolean>>({})
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)

  // Mapas descriptografados apenas em memória RAM
  const [senhasEmMemoria, setSenhasEmMemoria] = useState<Record<string, string>>({})
  const [notasEmMemoria, setNotasEmMemoria] = useState<Record<string, string>>({})
  const [wifiEmMemoria, setWifiEmMemoria] = useState<Record<string, string>>({})

  // Controles do Cofre Zero-Knowledge
  const [chaveMestraInput, setChaveMestraInput] = useState('')
  const [chaveMestraConfirma, setChaveMestraConfirma] = useState('')
  const [lembrarSessao, setLembrarSessao] = useState(true)
  const [processandoVault, setProcessandoVault] = useState(false)
  const [migrandoLegado, setMigrandoLegado] = useState(false)
  const [erroVault, setErroVault] = useState<string | null>(null)
  const [avisoVault, setAvisoVault] = useState<string | null>(null)
  const masterInputRef = useRef<HTMLInputElement>(null)

  // Formulário de Credencial
  const [titulo, setTitulo] = useState('')
  const [login, setLogin] = useState('')
  const [senha, setSenha] = useState('')
  const [notasSeguras, setNotasSeguras] = useState('')
  const [nivel, setNivel] = useState<'compartilhado' | 'master'>('compartilhado')

  // Formulário de WiFi
  const [wifiEditId, setWifiEditId] = useState<string | null>(null)
  const [wifiApelido, setWifiApelido] = useState('')
  const [wifiSsid, setWifiSsid] = useState('')
  const [wifiSenha, setWifiSenha] = useState('')
  const [wifiSeguranca, setWifiSeguranca] = useState('WPA2/WPA3')
  const [wifiVisitante, setWifiVisitante] = useState(false)
  const [editandoWifi, setEditandoWifi] = useState(false)
  const [salvandoWifi, setSalvandoWifi] = useState(false)
  const [verWifiMap, setVerWifiMap] = useState<Record<string, boolean>>({})

  const carregarDados = useCallback(async () => {
    try {
      setCarregando(true)
      const { data: credsData } = await supabase
        .from('cofre_credenciais')
        .select('*')
        .order('titulo', { ascending: true })

      if (credsData) setCredenciais(credsData as Credencial[])

      const { data: configData } = await supabase
        .from('configuracoes_casa')
        .select('valor')
        .eq('id', wifiConfigKey)
        .maybeSingle()

      if (configData && configData.valor) {
        const wifiVal = configData.valor as WifiConfigPayload
        if (Array.isArray(wifiVal.redes) && wifiVal.redes.length > 0) {
          setRedesWifi(wifiVal.redes)
        } else if (wifiVal.nomeRedeSsid) {
          setRedesWifi([
            {
              id: 'principal',
              apelido: 'Wi-Fi Principal da Casa',
              nomeRedeSsid: wifiVal.nomeRedeSsid,
              senhaRede: wifiVal.senhaRede || '',
              tipoSeguranca: wifiVal.tipoSeguranca || 'WPA2/WPA3',
              ehRedeVisitantes: Boolean(wifiVal.ehRedeVisitantes),
            },
          ])
        } else {
          setRedesWifi([])
        }
      } else {
        setRedesWifi([])
      }
    } finally {
      setCarregando(false)
    }
  }, [wifiConfigKey])

  useEffect(() => {
    void carregarDados()
  }, [carregarDados])

  // Descriptografa em memória RAM sempre que o cofre estiver desbloqueado
  useEffect(() => {
    let cancelado = false

    const descriptografarTudo = async () => {
      if (!isUnlocked) {
        setSenhasEmMemoria({})
        setNotasEmMemoria({})
        setWifiEmMemoria({})
        return
      }

      const novoMapaSenhas: Record<string, string> = {}
      const novoMapaNotas: Record<string, string> = {}
      for (const c of credenciais) {
        try {
          novoMapaSenhas[c.id] = await decryptText(c.senha_criptografada)
        } catch {
          novoMapaSenhas[c.id] = '[Chave incompatível]'
        }
        if (c.notas_seguras) {
          try {
            novoMapaNotas[c.id] = await decryptText(c.notas_seguras)
          } catch {
            novoMapaNotas[c.id] = '[Chave incompatível]'
          }
        }
      }

      const novoMapaWifi: Record<string, string> = {}
      for (const r of redesWifi) {
        const chave = r.id || r.nomeRedeSsid
        try {
          novoMapaWifi[chave] = await decryptText(r.senhaRede)
        } catch {
          novoMapaWifi[chave] = '[Chave incompatível]'
        }
      }

      if (!cancelado) {
        setSenhasEmMemoria(novoMapaSenhas)
        setNotasEmMemoria(novoMapaNotas)
        setWifiEmMemoria(novoMapaWifi)
      }
    }

    void descriptografarTudo()
    return () => {
      cancelado = true
    }
  }, [credenciais, redesWifi, isUnlocked, decryptText])

  const solicitarDesbloqueio = (motivo: string) => {
    setErroVault(null)
    setAvisoVault(motivo)
    masterInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setTimeout(() => masterInputRef.current?.focus(), 180)
  }

  const handleConfigurarChaveMestra = async (e: React.FormEvent) => {
    e.preventDefault()
    setErroVault(null)
    setAvisoVault(null)

    if (chaveMestraInput.trim().length < 6) {
      setErroVault('Escolha uma Chave Mestra com pelo menos 6 caracteres.')
      return
    }
    if (chaveMestraInput !== chaveMestraConfirma) {
      setErroVault('A confirmação da Chave Mestra não confere.')
      return
    }

    setProcessandoVault(true)
    try {
      await setupVault(chaveMestraInput, lembrarSessao)
      setChaveMestraInput('')
      setChaveMestraConfirma('')
      setAvisoVault(
        'Chave Mestra Zero-Knowledge configurada! A senha jamais saiu deste navegador.'
      )
    } catch (err: unknown) {
      setErroVault(err instanceof Error ? err.message : 'Falha ao configurar Chave Mestra.')
    } finally {
      setProcessandoVault(false)
    }
  }

  const handleDesbloquearCofre = async (e: React.FormEvent) => {
    e.preventDefault()
    setErroVault(null)
    setAvisoVault(null)

    if (!chaveMestraInput) {
      setErroVault('Informe a Chave Mestra da Família.')
      return
    }

    setProcessandoVault(true)
    try {
      await unlockVault(chaveMestraInput, lembrarSessao)
      setChaveMestraInput('')
      setAvisoVault('Cofre desbloqueado em memória RAM com sucesso!')
    } catch (err: unknown) {
      setErroVault(err instanceof Error ? err.message : 'Chave Mestra incorreta.')
    } finally {
      setProcessandoVault(false)
    }
  }

  const handleBloquearCofre = () => {
    lockVault()
    setVisibilidade({})
    setVerWifiMap({})
    setAvisoVault('Cofre bloqueado e chave removida da memória RAM.')
  }

  const credenciaisTextoPlano = credenciais.filter(
    (c) =>
      (c.senha_criptografada && !isEncryptedE2EE(c.senha_criptografada)) ||
      (c.notas_seguras && !isEncryptedE2EE(c.notas_seguras))
  )
  const redesWifiTextoPlano = redesWifi.filter(
    (r) => r.senhaRede && !isEncryptedE2EE(r.senhaRede)
  )
  const totalLegadoTextoPlano = credenciaisTextoPlano.length + redesWifiTextoPlano.length

  const persistirListaWifi = async (novaLista: WifiFamiliar[]) => {
    const principal = novaLista[0] || {
      nomeRedeSsid: '',
      senhaRede: '',
      tipoSeguranca: 'WPA2/WPA3',
      ehRedeVisitantes: false,
    }
    const valor = {
      nomeRedeSsid: principal.nomeRedeSsid,
      senhaRede: principal.senhaRede,
      tipoSeguranca: principal.tipoSeguranca,
      ehRedeVisitantes: principal.ehRedeVisitantes,
      redes: novaLista,
    }
    const { error } = await supabase
      .from('configuracoes_casa')
      .upsert({ id: wifiConfigKey, valor })
    if (error) throw error
    setRedesWifi(novaLista)
  }

  const handleBlindarDadosExistentes = async () => {
    if (!isUnlocked) {
      solicitarDesbloqueio(
        'Desbloqueie ou configure a Chave Mestra primeiro para migrar os dados existentes para AES-256-GCM.'
      )
      return
    }
    if (totalLegadoTextoPlano === 0 || migrandoLegado) return

    setMigrandoLegado(true)
    setErroVault(null)
    try {
      let migradasCreds = 0
      for (const c of credenciaisTextoPlano) {
        const senhaCifrada = isEncryptedE2EE(c.senha_criptografada)
          ? c.senha_criptografada
          : await encryptText(c.senha_criptografada)

        const notasCifradas =
          c.notas_seguras && !isEncryptedE2EE(c.notas_seguras)
            ? await encryptText(c.notas_seguras)
            : c.notas_seguras ?? null

        const updatePayload: Record<string, unknown> = {
          senha_criptografada: senhaCifrada,
          notas_seguras: notasCifradas,
          versao_criptografia: 'v1-aes256gcm',
        }

        let { error } = await supabase
          .from('cofre_credenciais')
          .update(updatePayload)
          .eq('id', c.id)

        if (error) {
          delete updatePayload.versao_criptografia
          const retry = await supabase
            .from('cofre_credenciais')
            .update(updatePayload)
            .eq('id', c.id)
          error = retry.error
        }

        if (error) throw error
        migradasCreds++
      }

      let migradasWifi = 0
      if (redesWifiTextoPlano.length > 0) {
        const listaBlindada: WifiFamiliar[] = []
        for (const r of redesWifi) {
          if (r.senhaRede && !isEncryptedE2EE(r.senhaRede)) {
            listaBlindada.push({
              ...r,
              senhaRede: await encryptText(r.senhaRede),
            })
            migradasWifi++
          } else {
            listaBlindada.push(r)
          }
        }
        await persistirListaWifi(listaBlindada)
      }

      await carregarDados()
      setAvisoVault(
        `🛡️ Blindagem concluída! ${migradasCreds} credencial(is) e ${migradasWifi} rede(s) Wi-Fi migradas para AES-256-GCM Zero-Knowledge (enc:v1:).`
      )
    } catch (err: unknown) {
      setErroVault(
        err instanceof Error ? err.message : 'Erro ao migrar dados para AES-256-GCM.'
      )
    } finally {
      setMigrandoLegado(false)
    }
  }

  const toggleVisibilidade = (c: Credencial) => {
    const cifrada =
      isEncryptedE2EE(c.senha_criptografada) || isEncryptedE2EE(c.notas_seguras)
    if (cifrada && !isUnlocked) {
      solicitarDesbloqueio(
        `Digite a Chave Mestra da Família para descriptografar "${c.titulo}" localmente.`
      )
      return
    }
    setVisibilidade((prev) => ({ ...prev, [c.id]: !prev[c.id] }))
  }

  const toggleVisibilidadeWifi = (r: WifiFamiliar) => {
    const chave = r.id || r.nomeRedeSsid
    if (isEncryptedE2EE(r.senhaRede) && !isUnlocked) {
      solicitarDesbloqueio(
        `Digite a Chave Mestra da Família para revelar a senha da rede Wi-Fi "${r.nomeRedeSsid}".`
      )
      return
    }
    setVerWifiMap((prev) => ({ ...prev, [chave]: !prev[chave] }))
  }

  const handleAdicionar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!titulo.trim() || !senha.trim() || salvando) return

    if (!isUnlocked) {
      solicitarDesbloqueio(
        isConfigured
          ? 'Desbloqueie o Cofre Zero-Knowledge antes de salvar uma nova credencial criptografada.'
          : 'Configure a Chave Mestra da Família acima para criptografar suas senhas com AES-256-GCM antes de enviar ao banco.'
      )
      return
    }

    setSalvando(true)
    try {
      const senhaCifrada = await encryptText(senha)
      const notasCifradas = notasSeguras.trim()
        ? await encryptText(notasSeguras.trim())
        : null

      const nova: Record<string, unknown> = {
        titulo: titulo.trim(),
        login_usuario: login.trim(),
        senha_criptografada: senhaCifrada,
        notas_seguras: notasCifradas,
        nivel,
        versao_criptografia: 'v1-aes256gcm',
      }

      let { data, error } = await supabase
        .from('cofre_credenciais')
        .insert([nova])
        .select()

      if (error) {
        delete nova.versao_criptografia
        const retry = await supabase.from('cofre_credenciais').insert([nova]).select()
        data = retry.data
        error = retry.error
      }

      if (error) {
        alert('Erro ao salvar no cofre: ' + error.message)
      } else if (data && data[0]) {
        setCredenciais((prev) => [...prev, data[0] as Credencial])
        setTitulo('')
        setLogin('')
        setSenha('')
        setNotasSeguras('')
      }
    } finally {
      setSalvando(false)
    }
  }

  const handleSalvarWifi = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isUnlocked) {
      solicitarDesbloqueio(
        isConfigured
          ? 'Desbloqueie o Cofre Zero-Knowledge para criptografar a senha do Wi-Fi antes de salvar.'
          : 'Configure a Chave Mestra da Família no topo da página para blindar a senha do Wi-Fi com AES-256-GCM.'
      )
      return
    }

    setSalvandoWifi(true)
    try {
      const senhaWifiCifrada = await encryptText(wifiSenha.trim())
      const novaRede: WifiFamiliar = {
        id: wifiEditId || `wifi-${Date.now()}`,
        apelido: wifiApelido.trim() || wifiSsid.trim(),
        nomeRedeSsid: wifiSsid.trim(),
        senhaRede: senhaWifiCifrada,
        tipoSeguranca: wifiSeguranca || 'WPA2/WPA3',
        ehRedeVisitantes: wifiVisitante,
      }
      const lista = [...redesWifi]
      const idx = lista.findIndex(
        (r) =>
          (wifiEditId && r.id === wifiEditId) ||
          r.nomeRedeSsid.toLowerCase() === novaRede.nomeRedeSsid.toLowerCase()
      )
      if (idx >= 0) {
        lista[idx] = novaRede
      } else {
        lista.push(novaRede)
      }
      await persistirListaWifi(lista)
      setEditandoWifi(false)
      setWifiEditId(null)
    } catch (err: unknown) {
      alert(
        'Erro ao salvar Wi-Fi: ' +
          (err instanceof Error ? err.message : 'Falha inesperada')
      )
    } finally {
      setSalvandoWifi(false)
    }
  }

  const handleExcluirWifi = async (idOuSsid: string) => {
    if (!confirm('Deseja remover esta rede Wi-Fi da lista compartilhada?')) return
    try {
      const novaLista = redesWifi.filter((r) => (r.id || r.nomeRedeSsid) !== idOuSsid)
      await persistirListaWifi(novaLista)
    } catch (err: unknown) {
      alert(
        'Erro ao excluir Wi-Fi: ' +
          (err instanceof Error ? err.message : 'Falha inesperada')
      )
    }
  }

  const excluirCredencial = async (id: string) => {
    if (!confirm('Deseja excluir esta senha do cofre?')) return
    try {
      await supabase.from('cofre_credenciais').delete().eq('id', id)
      setCredenciais((prev) => prev.filter((c) => c.id !== id))
    } catch (err) {
      console.error(err)
    }
  }

  const corBordaVault = isUnlocked
    ? 'var(--cor-sucesso)'
    : isConfigured
    ? 'var(--cor-primaria)'
    : 'var(--cor-alerta)'

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '24px',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.025em' }}>
            Cofre Soberano Zero-Knowledge & Wi-Fi
          </h1>
          <p style={{ color: 'var(--texto-secundario)', fontSize: '0.875rem', marginTop: '4px' }}>
            Criptografia ponta-a-ponta no navegador (AES-256-GCM + PBKDF2-SHA256) compatível com Web & Android.
          </p>
        </div>

        <span
          className={`badge ${
            isUnlocked ? 'badge-success' : isConfigured ? 'badge-primary' : 'badge-warning'
          }`}
          style={{ fontSize: '0.82rem', padding: '6px 14px' }}
        >
          {vaultStatus === 'loading'
            ? '⏳ Verificando Enclave...'
            : isUnlocked
            ? '🔓 Desbloqueado em Memória'
            : isConfigured
            ? '🔒 Bloqueado (Criptografado)'
            : '🛡️ Ainda não configurado'}
        </span>
      </div>

      {/* Card de Criptografia Zero-Knowledge AES-256-GCM */}
      <div
        className="card"
        style={{
          borderLeft: `5px solid ${corBordaVault}`,
          marginBottom: '28px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div style={{ flex: '1 1 420px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                {isUnlocked
                  ? '🔓 Cofre da Família Desbloqueado em Memória RAM'
                  : isConfigured
                  ? '🔒 Cofre Bloqueado (Criptografado com AES-256-GCM)'
                  : '🛡️ Ainda não configurado (Configurar Chave Mestra da Família)'}
              </h2>
              <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>
                PBKDF2-SHA256 • {iteracoes.toLocaleString('pt-BR')} iterações
              </span>
            </div>

            <p
              style={{
                fontSize: '0.83rem',
                color: 'var(--texto-secundario)',
                marginTop: '6px',
                lineHeight: 1.5,
              }}
            >
              {isUnlocked
                ? `A chave AES-256 derivada para ${familia.nome || 'sua família'} está ativa apenas na memória deste navegador. Todas as novas credenciais e redes Wi-Fi são gravadas no formato enc:v1: antes de sair do dispositivo.`
                : isConfigured
                ? 'Suas senhas estão cifradas com AES-256-GCM Zero-Knowledge. Nem o servidor nem o banco de dados conhecem sua Chave Mestra — informe-a abaixo para revelar ou adicionar itens.'
                : 'Crie a Chave Mestra Zero-Knowledge da sua família. Ela deriva localmente uma chave AES-256-GCM (310.000 rodadas PBKDF2) compatível com o App Android e JAMAIS é enviada ao servidor.'}
            </p>
          </div>

          {isUnlocked && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              {totalLegadoTextoPlano > 0 && (
                <button
                  type="button"
                  onClick={handleBlindarDadosExistentes}
                  disabled={migrandoLegado}
                  className="btn btn-primary"
                  style={{
                    backgroundColor: 'var(--cor-sucesso)',
                    borderColor: 'var(--cor-sucesso)',
                  }}
                >
                  {migrandoLegado
                    ? '⏳ Blindando com AES-256-GCM...'
                    : `🛡️ Blindar Dados Existentes (Migrar Texto Plano → AES-256-GCM) (${totalLegadoTextoPlano})`}
                </button>
              )}
              <button
                type="button"
                onClick={handleBloquearCofre}
                className="btn btn-secondary"
              >
                🔒 Bloquear Cofre
              </button>
            </div>
          )}
        </div>

        {/* Formulário de Desbloqueio quando configurado e bloqueado */}
        {vaultStatus === 'locked' && (
          <form
            onSubmit={handleDesbloquearCofre}
            style={{
              marginTop: '18px',
              paddingTop: '16px',
              borderTop: '1px solid var(--borda)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              alignItems: 'flex-end',
            }}
          >
            <div className="form-group" style={{ marginBottom: 0, flex: '1 1 260px' }}>
              <label className="form-label">Chave Mestra da Família (Zero-Knowledge)</label>
              <input
                ref={masterInputRef}
                type="password"
                className="input"
                placeholder="Digite a Chave Mestra para descriptografar localmente..."
                value={chaveMestraInput}
                onChange={(e) => setChaveMestraInput(e.target.value)}
                required
              />
            </div>

            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.8rem',
                color: 'var(--texto-secundario)',
                height: '42px',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={lembrarSessao}
                onChange={(e) => setLembrarSessao(e.target.checked)}
              />
              Manter nesta aba (sessionStorage)
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ height: '42px' }}
              disabled={processandoVault}
            >
              {processandoVault ? 'Derivando PBKDF2...' : '🔓 Desbloquear Cofre'}
            </button>
          </form>
        )}

        {/* Formulário de Primeiro Setup quando ainda não configurado */}
        {vaultStatus === 'unconfigured' && (
          <form
            onSubmit={handleConfigurarChaveMestra}
            style={{
              marginTop: '18px',
              paddingTop: '16px',
              borderTop: '1px solid var(--borda)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
              alignItems: 'flex-end',
            }}
          >
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Nova Chave Mestra da Família</label>
              <input
                ref={masterInputRef}
                type="password"
                minLength={6}
                className="input"
                placeholder="Mínimo 6 caracteres"
                value={chaveMestraInput}
                onChange={(e) => setChaveMestraInput(e.target.value)}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Confirmar Chave Mestra</label>
              <input
                type="password"
                minLength={6}
                className="input"
                placeholder="Repita a Chave Mestra"
                value={chaveMestraConfirma}
                onChange={(e) => setChaveMestraConfirma(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.78rem',
                  color: 'var(--texto-secundario)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={lembrarSessao}
                  onChange={(e) => setLembrarSessao(e.target.checked)}
                />
                Manter chave ativa nesta aba
              </label>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ height: '42px' }}
                disabled={processandoVault}
              >
                {processandoVault
                  ? 'Gerando Salt & Derivando...'
                  : '🛡️ Configurar Chave Mestra da Família'}
              </button>
            </div>
          </form>
        )}

        {totalLegadoTextoPlano > 0 && !isUnlocked && (
          <div
            style={{
              marginTop: '14px',
              padding: '10px 14px',
              borderRadius: 'var(--raio-md)',
              backgroundColor: 'var(--cor-alerta-suave)',
              color: 'var(--cor-alerta)',
              fontSize: '0.82rem',
              fontWeight: 500,
            }}
          >
            ⚠️ Detectamos <strong>{totalLegadoTextoPlano}</strong> item(ns) legado(s) ainda em texto plano.{' '}
            {isConfigured
              ? 'Desbloqueie o cofre acima para migrá-los com 1 clique para AES-256-GCM!'
              : 'Configure a Chave Mestra acima para blindar todos os itens existentes com 1 clique!'}
          </div>
        )}

        {erroVault && (
          <div
            style={{
              marginTop: '12px',
              padding: '10px 14px',
              borderRadius: 'var(--raio-md)',
              backgroundColor: 'var(--cor-perigo-suave)',
              color: 'var(--cor-perigo)',
              fontSize: '0.82rem',
              fontWeight: 600,
            }}
          >
            ❌ {erroVault}
          </div>
        )}

        {avisoVault && !erroVault && (
          <div
            style={{
              marginTop: '12px',
              padding: '10px 14px',
              borderRadius: 'var(--raio-md)',
              backgroundColor: 'var(--cor-primaria-suave)',
              color: 'var(--cor-primaria)',
              fontSize: '0.82rem',
              fontWeight: 600,
            }}
          >
            🔐 {avisoVault}
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '32px', marginBottom: '32px' }}>
        {/* Painel Wi-Fi Compartilhado */}
        <div className="card" style={{ borderLeft: '4px solid var(--cor-sucesso)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
            <div>
              <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '8px' }}>
                📶 Redes Wi-Fi Compartilhadas da Família ({redesWifi.length})
              </h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)', marginBottom: '16px' }}>
                Senhas Wi-Fi cifradas com AES-256-GCM no navegador e sincronizadas com o App Android da família.
              </p>
            </div>
            {!editandoWifi && (
              <button
                type="button"
                onClick={() => {
                  setWifiEditId(null)
                  setWifiApelido('')
                  setWifiSsid('')
                  setWifiSenha('')
                  setWifiSeguranca('WPA2/WPA3')
                  setWifiVisitante(false)
                  setEditandoWifi(true)
                }}
                className="btn btn-primary"
                style={{ fontSize: '0.8rem', padding: '6px 12px' }}
              >
                + Nova Rede Wi-Fi
              </button>
            )}
          </div>

          {editandoWifi && (
            <form
              onSubmit={handleSalvarWifi}
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '16px',
                alignItems: 'flex-end',
                backgroundColor: 'var(--bg-hover)',
                padding: '16px',
                borderRadius: 'var(--raio-md)',
                marginBottom: '16px',
              }}
            >
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Local / Apelido</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: Casa 5G, Casa da Vó"
                  value={wifiApelido}
                  onChange={(e) => setWifiApelido(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Nome da Rede (SSID)</label>
                <input
                  type="text"
                  className="input"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  required
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Senha do Wi-Fi (será cifrada E2EE)</label>
                <input
                  type="text"
                  className="input"
                  value={wifiSenha}
                  onChange={(e) => setWifiSenha(e.target.value)}
                  required
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Segurança</label>
                <input
                  type="text"
                  className="input"
                  value={wifiSeguranca}
                  onChange={(e) => setWifiSeguranca(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={wifiVisitante}
                  onChange={(e) => setWifiVisitante(e.target.checked)}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <label style={{ fontSize: '0.85rem' }}>Rede de Visitantes</label>
              </div>
              <div style={{ display: 'flex', gap: '12px', gridColumn: '1 / -1' }}>
                <button type="submit" className="btn btn-primary" disabled={salvandoWifi}>
                  {salvandoWifi ? 'Criptografando & Salvando...' : '🔒 Salvar Rede Wi-Fi (E2EE)'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditandoWifi(false)}
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}

          {redesWifi.length > 0 ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                gap: '12px',
              }}
            >
              {redesWifi.map((r, idx) => {
                const chave = r.id || r.nomeRedeSsid
                const cifrada = isEncryptedE2EE(r.senhaRede)
                const verSenha = Boolean(verWifiMap[chave]) && (!cifrada || isUnlocked)
                const senhaPlana = cifrada
                  ? wifiEmMemoria[chave] || ''
                  : r.senhaRede

                return (
                  <div
                    key={chave}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      backgroundColor: 'var(--cor-sucesso-suave)',
                      padding: '16px',
                      borderRadius: 'var(--raio-md)',
                      border: '1px solid var(--cor-sucesso)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--texto-secundario)' }}>
                          {r.apelido || r.nomeRedeSsid} {idx === 0 ? '⭐ Principal' : ''}
                        </div>
                        <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--cor-sucesso)' }}>
                          SSID: {r.nomeRedeSsid}
                        </div>
                        <div style={{ marginTop: '4px' }}>
                          {cifrada ? (
                            <span className="badge badge-primary" style={{ fontSize: '0.68rem' }}>
                              🔒 AES-256-GCM Zero-Knowledge
                            </span>
                          ) : (
                            <span className="badge badge-warning" style={{ fontSize: '0.68rem' }}>
                              ⚠️ Texto Plano Legado
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            if (cifrada && !isUnlocked) {
                              solicitarDesbloqueio(
                                `Desbloqueie a Chave Mestra para editar a rede "${r.nomeRedeSsid}".`
                              )
                              return
                            }
                            setWifiEditId(r.id || r.nomeRedeSsid)
                            setWifiApelido(r.apelido || r.nomeRedeSsid)
                            setWifiSsid(r.nomeRedeSsid)
                            setWifiSenha(senhaPlana)
                            setWifiSeguranca(r.tipoSeguranca || 'WPA2/WPA3')
                            setWifiVisitante(Boolean(r.ehRedeVisitantes))
                            setEditandoWifi(true)
                          }}
                          style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                          title="Editar"
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExcluirWifi(chave)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                          title="Excluir"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <div
                        style={{
                          fontSize: '0.98rem',
                          fontWeight: 700,
                          color: 'var(--cor-sucesso)',
                          fontFamily: 'monospace',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {cifrada && !isUnlocked
                          ? '🔒 Desbloqueie para revelar'
                          : verSenha
                          ? senhaPlana
                          : '••••••••••••'}
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => toggleVisibilidadeWifi(r)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: '1.15rem',
                          }}
                          title={
                            cifrada && !isUnlocked
                              ? 'Informar Chave Mestra para revelar'
                              : verSenha
                              ? 'Ocultar'
                              : 'Revelar'
                          }
                        >
                          {cifrada && !isUnlocked ? '🔑' : verSenha ? '🙈' : '👁️'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (cifrada && !isUnlocked) {
                              solicitarDesbloqueio(
                                `Informe a Chave Mestra para copiar a senha da rede "${r.nomeRedeSsid}".`
                              )
                              return
                            }
                            navigator.clipboard.writeText(senhaPlana)
                            alert('Senha do Wi-Fi copiada!')
                          }}
                          className="btn btn-primary"
                          style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        >
                          📋 Copiar
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div
              style={{
                padding: '16px',
                backgroundColor: 'var(--bg-hover)',
                borderRadius: 'var(--raio-md)',
                textAlign: 'center',
                color: 'var(--texto-secundario)',
              }}
            >
              Nenhuma rede Wi-Fi cadastrada. Clique em &quot;+ Nova Rede Wi-Fi&quot; para adicionar.
            </div>
          )}
        </div>

        {/* Formulário de Nova Credencial */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 600 }}>
              Adicionar Nova Credencial Criptografada (E2EE)
            </h2>
            <span className="badge badge-primary" style={{ fontSize: '0.72rem' }}>
              🔒 Cifrada no navegador antes do envio (enc:v1:)
            </span>
          </div>
          <form
            onSubmit={handleAdicionar}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '16px',
              alignItems: 'flex-end',
            }}
          >
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Serviço / Título</label>
              <input
                type="text"
                className="input"
                placeholder="Ex: Banco Principal, Netflix, Gov.br"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Usuário / Login</label>
              <input
                type="text"
                className="input"
                placeholder="Ex: conta@email.com"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Senha (AES-256-GCM)</label>
              <input
                type="password"
                className="input"
                placeholder="Senha secreta"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Notas Seguras (Opcional - E2EE)</label>
              <input
                type="text"
                className="input"
                placeholder="PIN, códigos 2FA, perguntas..."
                value={notasSeguras}
                onChange={(e) => setNotasSeguras(e.target.value)}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Nível de Proteção</label>
              <select
                className="input"
                value={nivel}
                onChange={(e) =>
                  setNivel(e.target.value as 'compartilhado' | 'master')
                }
              >
                <option value="compartilhado">Compartilhado (Família)</option>
                <option value="master">Master (Apenas Pais)</option>
              </select>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ height: '42px' }}
              disabled={salvando}
            >
              {salvando ? 'Cifrando...' : '🔒 Guardar no Cofre'}
            </button>
          </form>
        </div>
      </div>

      {/* Credenciais Salvas */}
      <div style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '16px' }}>
          Senhas Compartilhadas & Mestre ({credenciais.length})
        </h2>
        {credenciais.length === 0 && !carregando ? (
          <div
            className="card"
            style={{ padding: '24px', textAlign: 'center', color: 'var(--texto-secundario)' }}
          >
            Nenhuma senha guardada no cofre ainda.
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
              gap: '20px',
            }}
          >
            {credenciais.map((c) => {
              const cifrada = isEncryptedE2EE(c.senha_criptografada)
              const estaVisivel = Boolean(visibilidade[c.id]) && (!cifrada || isUnlocked)
              const isMaster = c.nivel === 'master'
              const senhaPlana = cifrada
                ? senhasEmMemoria[c.id] || ''
                : c.senha_criptografada
              const notaPlana = c.notas_seguras
                ? isEncryptedE2EE(c.notas_seguras)
                  ? notasEmMemoria[c.id] || ''
                  : c.notas_seguras
                : ''

              return (
                <div
                  key={c.id}
                  className="card"
                  style={{
                    borderLeft: isMaster
                      ? '4px solid var(--cor-perigo)'
                      : '4px solid var(--cor-primaria)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      marginBottom: '12px',
                      gap: '8px',
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 700, fontSize: '1.08rem', display: 'block' }}>
                        {c.titulo}
                      </span>
                      <div style={{ marginTop: '4px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {cifrada ? (
                          <span className="badge badge-primary" style={{ fontSize: '0.68rem' }}>
                            🔒 AES-256-GCM Zero-Knowledge
                          </span>
                        ) : (
                          <span className="badge badge-warning" style={{ fontSize: '0.68rem' }}>
                            ⚠️ Texto Plano Legado
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <span className={`badge ${isMaster ? 'badge-danger' : 'badge-primary'}`}>
                        {isMaster ? 'Master' : 'Família'}
                      </span>
                      <button
                        type="button"
                        onClick={() => excluirCredencial(c.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--cor-perigo)',
                        }}
                        title="Excluir credencial"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      fontSize: '0.875rem',
                      marginBottom: '10px',
                      display: 'flex',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span style={{ color: 'var(--texto-secundario)' }}>Login:</span>
                    <strong style={{ userSelect: 'all' }}>{c.login_usuario || '-'}</strong>
                  </div>

                  <div
                    style={{
                      fontSize: '0.875rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '12px',
                      backgroundColor: 'var(--bg-hover)',
                      borderRadius: 'var(--raio-md)',
                    }}
                  >
                    <div
                      style={{
                        flex: 1,
                        fontFamily: 'monospace',
                        letterSpacing:
                          estaVisivel || (cifrada && !isUnlocked) ? 'normal' : '4px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        userSelect: estaVisivel ? 'all' : 'none',
                        color:
                          cifrada && !isUnlocked
                            ? 'var(--texto-secundario)'
                            : 'var(--texto-principal)',
                        fontSize: cifrada && !isUnlocked ? '0.78rem' : '0.875rem',
                      }}
                    >
                      {cifrada && !isUnlocked
                        ? '🔒 Chave Mestra exigida para revelar'
                        : estaVisivel
                        ? senhaPlana
                        : '••••••••••••'}
                    </div>

                    <div style={{ display: 'flex', gap: '8px', marginLeft: '12px' }}>
                      <button
                        type="button"
                        onClick={() => toggleVisibilidade(c)}
                        className="btn btn-secondary"
                        style={{ padding: '6px 8px' }}
                        title={
                          cifrada && !isUnlocked
                            ? 'Desbloquear Chave Mestra para revelar'
                            : estaVisivel
                            ? 'Ocultar'
                            : 'Revelar'
                        }
                      >
                        {cifrada && !isUnlocked ? '🔑' : estaVisivel ? '🙈' : '👁️'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (cifrada && !isUnlocked) {
                            solicitarDesbloqueio(
                              `Informe a Chave Mestra para copiar a senha de "${c.titulo}".`
                            )
                            return
                          }
                          navigator.clipboard.writeText(senhaPlana)
                          alert('Senha copiada para a área de transferência!')
                        }}
                        className="btn btn-secondary"
                        style={{ padding: '6px 8px' }}
                        title="Copiar senha"
                      >
                        📋
                      </button>
                    </div>
                  </div>

                  {c.notas_seguras && (
                    <div
                      style={{
                        marginTop: '10px',
                        padding: '8px 12px',
                        borderRadius: 'var(--raio-sm)',
                        backgroundColor: 'var(--bg-app)',
                        border: '1px dashed var(--borda)',
                        fontSize: '0.78rem',
                        color: 'var(--texto-secundario)',
                      }}
                    >
                      <strong>Notas Seguras: </strong>
                      {isEncryptedE2EE(c.notas_seguras) && !isUnlocked
                        ? '🔒 Criptografado com AES-256-GCM'
                        : estaVisivel
                        ? notaPlana
                        : '•••••••• (clique em revelar)'}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
