'use client'

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useFamilia } from '@/lib/tenant/FamiliaContext'
import {
  ZK_DEFAULT_ITERATIONS,
  ZK_VERIFIER_CONSTANT,
  createZeroKnowledgeSetup,
  decryptE2EE,
  encryptE2EE,
  exportRawKeyB64,
  importRawKeyB64,
  isEncryptedE2EE,
  verifyAndDeriveZeroKnowledgeKey,
} from './e2ee'

export type VaultStatus = 'loading' | 'unconfigured' | 'locked' | 'unlocked'

interface VaultMetadata {
  salt_b64: string
  iteracoes: number
  verificador_zk: string
}

interface VaultContextType {
  status: VaultStatus
  isUnlocked: boolean
  isConfigured: boolean
  vaultKey: CryptoKey | null
  saltB64: string
  iteracoes: number
  verificadorZk: string
  setupVault: (passphrase: string, rememberInSession?: boolean) => Promise<void>
  unlockVault: (passphrase: string, rememberInSession?: boolean) => Promise<void>
  lockVault: () => void
  refreshVaultMetadata: () => Promise<VaultMetadata | null>
  encryptText: (plaintext: string) => Promise<string>
  decryptText: (payload: string) => Promise<string>
  isEncrypted: (val: unknown) => val is string
}

const VaultContext = createContext<VaultContextType>({
  status: 'loading',
  isUnlocked: false,
  isConfigured: false,
  vaultKey: null,
  saltB64: '',
  iteracoes: ZK_DEFAULT_ITERATIONS,
  verificadorZk: '',
  setupVault: async () => {},
  unlockVault: async () => {},
  lockVault: () => {},
  refreshVaultMetadata: async () => null,
  encryptText: async (t) => t,
  decryptText: async (t) => t,
  isEncrypted: isEncryptedE2EE,
})

function getSessionKeyName(familiaId: string): string {
  return `familia_os_zk_session_v1:${familiaId}`
}

function extractMetadataFromResponse(raw: Record<string, unknown> | null): VaultMetadata | null {
  if (!raw) return null
  const cfg =
    raw.config && typeof raw.config === 'object'
      ? (raw.config as Record<string, unknown>)
      : raw.seguranca && typeof raw.seguranca === 'object'
      ? (raw.seguranca as Record<string, unknown>)
      : raw

  const salt_b64 = typeof cfg.salt_b64 === 'string' ? cfg.salt_b64 : ''
  const verificador_zk = typeof cfg.verificador_zk === 'string' ? cfg.verificador_zk : ''
  const iteracoes =
    typeof cfg.iteracoes === 'number' && cfg.iteracoes > 0
      ? cfg.iteracoes
      : ZK_DEFAULT_ITERATIONS

  if (!salt_b64 || !verificador_zk) {
    return null
  }
  return { salt_b64, iteracoes, verificador_zk }
}

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const { familiaId, carregandoTenant } = useFamilia()
  const [status, setStatus] = useState<VaultStatus>('loading')
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null)
  const [saltB64, setSaltB64] = useState<string>('')
  const [iteracoes, setIteracoes] = useState<number>(ZK_DEFAULT_ITERATIONS)
  const [verificadorZk, setVerificadorZk] = useState<string>('')

  const fetchVaultMetadata = useCallback(async (targetFamiliaId: string): Promise<VaultMetadata | null> => {
    try {
      const res = await fetch(
        `/api/muse/config?familia_id=${encodeURIComponent(targetFamiliaId)}`,
        { cache: 'no-store' }
      )
      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>
        const meta = extractMetadataFromResponse(json)
        if (meta) return meta
      }
    } catch {
      // Fallback direto para tabela seguranca_criptografia no Supabase
    }

    try {
      const { data } = await supabase
        .from('seguranca_criptografia')
        .select('salt_b64, iteracoes, verificador_zk')
        .eq('familia_id', targetFamiliaId)
        .maybeSingle()

      if (data?.salt_b64 && data?.verificador_zk) {
        return {
          salt_b64: String(data.salt_b64),
          iteracoes: Number(data.iteracoes) || ZK_DEFAULT_ITERATIONS,
          verificador_zk: String(data.verificador_zk),
        }
      }
    } catch {
      // Se a tabela ainda não existir no ambiente, considera não configurado
    }

    return null
  }, [])

  const refreshVaultMetadata = useCallback(async (): Promise<VaultMetadata | null> => {
    if (!familiaId) return null
    const meta = await fetchVaultMetadata(familiaId)
    if (!meta) {
      setSaltB64('')
      setVerificadorZk('')
      setIteracoes(ZK_DEFAULT_ITERATIONS)
      setVaultKey(null)
      setStatus('unconfigured')
      return null
    }

    setSaltB64(meta.salt_b64)
    setIteracoes(meta.iteracoes)
    setVerificadorZk(meta.verificador_zk)

    if (typeof window !== 'undefined') {
      try {
        const savedKeyB64 = window.sessionStorage.getItem(getSessionKeyName(familiaId))
        if (savedKeyB64) {
          const restoredKey = await importRawKeyB64(savedKeyB64)
          const plainVerifier = await decryptE2EE(meta.verificador_zk, restoredKey)
          if (plainVerifier === ZK_VERIFIER_CONSTANT) {
            setVaultKey(restoredKey)
            setStatus('unlocked')
            return meta
          }
          window.sessionStorage.removeItem(getSessionKeyName(familiaId))
        }
      } catch {
        try {
          window.sessionStorage.removeItem(getSessionKeyName(familiaId))
        } catch {}
      }
    }

    setVaultKey((currentKey) => {
      if (currentKey) {
        setStatus('unlocked')
        return currentKey
      }
      setStatus('locked')
      return null
    })
    return meta
  }, [familiaId, fetchVaultMetadata])

  useEffect(() => {
    if (carregandoTenant) return
    let active = true

    const init = async () => {
      setStatus('loading')
      setVaultKey(null)
      const meta = await fetchVaultMetadata(familiaId)
      if (!active) return

      if (!meta) {
        setSaltB64('')
        setVerificadorZk('')
        setIteracoes(ZK_DEFAULT_ITERATIONS)
        setStatus('unconfigured')
        return
      }

      setSaltB64(meta.salt_b64)
      setIteracoes(meta.iteracoes)
      setVerificadorZk(meta.verificador_zk)

      if (typeof window !== 'undefined') {
        try {
          const savedKeyB64 = window.sessionStorage.getItem(getSessionKeyName(familiaId))
          if (savedKeyB64) {
            const restoredKey = await importRawKeyB64(savedKeyB64)
            const plainVerifier = await decryptE2EE(meta.verificador_zk, restoredKey)
            if (!active) return
            if (plainVerifier === ZK_VERIFIER_CONSTANT) {
              setVaultKey(restoredKey)
              setStatus('unlocked')
              return
            }
            window.sessionStorage.removeItem(getSessionKeyName(familiaId))
          }
        } catch {
          try {
            window.sessionStorage.removeItem(getSessionKeyName(familiaId))
          } catch {}
        }
      }

      if (active) {
        setStatus('locked')
      }
    }

    void init()
    return () => {
      active = false
    }
  }, [familiaId, carregandoTenant, fetchVaultMetadata])

  const setupVault = useCallback(
    async (passphrase: string, rememberInSession: boolean = true) => {
      if (!passphrase || passphrase.trim().length < 6) {
        throw new Error('A Chave Mestra da Família deve ter pelo menos 6 caracteres.')
      }

      const setup = await createZeroKnowledgeSetup(passphrase, ZK_DEFAULT_ITERATIONS)

      let savedViaApi = false
      try {
        const res = await fetch('/api/muse/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            familia_id: familiaId,
            salt_b64: setup.salt_b64,
            iteracoes: setup.iteracoes,
            verificador_zk: setup.verificador_zk,
          }),
        })
        if (res.ok) {
          savedViaApi = true
        }
      } catch {
        savedViaApi = false
      }

      const { error: supaError } = await supabase.from('seguranca_criptografia').upsert(
        {
          familia_id: familiaId,
          salt_b64: setup.salt_b64,
          iteracoes: setup.iteracoes,
          verificador_zk: setup.verificador_zk,
          atualizado_em: new Date().toISOString(),
        },
        { onConflict: 'familia_id' }
      )

      if (!savedViaApi && supaError) {
        throw new Error(
          `Não foi possível persistir os metadados Zero-Knowledge: ${supaError.message}`
        )
      }

      setSaltB64(setup.salt_b64)
      setIteracoes(setup.iteracoes)
      setVerificadorZk(setup.verificador_zk)
      setVaultKey(setup.key)
      setStatus('unlocked')

      if (typeof window !== 'undefined') {
        try {
          if (rememberInSession) {
            const rawB64 = await exportRawKeyB64(setup.key)
            window.sessionStorage.setItem(getSessionKeyName(familiaId), rawB64)
          } else {
            window.sessionStorage.removeItem(getSessionKeyName(familiaId))
          }
        } catch {}
      }
    },
    [familiaId]
  )

  const unlockVault = useCallback(
    async (passphrase: string, rememberInSession: boolean = true) => {
      if (!passphrase) {
        throw new Error('Digite a Chave Mestra da Família para desbloquear.')
      }

      let currentSalt = saltB64
      let currentVerifier = verificadorZk
      let currentIter = iteracoes

      if (!currentSalt || !currentVerifier) {
        const meta = await fetchVaultMetadata(familiaId)
        if (!meta) {
          throw new Error(
            'A Chave Mestra Zero-Knowledge ainda não foi configurada para esta família.'
          )
        }
        currentSalt = meta.salt_b64
        currentVerifier = meta.verificador_zk
        currentIter = meta.iteracoes
        setSaltB64(currentSalt)
        setVerificadorZk(currentVerifier)
        setIteracoes(currentIter)
      }

      const derivedKey = await verifyAndDeriveZeroKnowledgeKey(
        passphrase,
        currentSalt,
        currentVerifier,
        currentIter
      )

      setVaultKey(derivedKey)
      setStatus('unlocked')

      if (typeof window !== 'undefined') {
        try {
          if (rememberInSession) {
            const rawB64 = await exportRawKeyB64(derivedKey)
            window.sessionStorage.setItem(getSessionKeyName(familiaId), rawB64)
          } else {
            window.sessionStorage.removeItem(getSessionKeyName(familiaId))
          }
        } catch {}
      }
    },
    [familiaId, saltB64, verificadorZk, iteracoes, fetchVaultMetadata]
  )

  const lockVault = useCallback(() => {
    setVaultKey(null)
    if (typeof window !== 'undefined' && familiaId) {
      try {
        window.sessionStorage.removeItem(getSessionKeyName(familiaId))
      } catch {}
    }
    setStatus(saltB64 && verificadorZk ? 'locked' : 'unconfigured')
  }, [familiaId, saltB64, verificadorZk])

  const encryptText = useCallback(
    async (plaintext: string): Promise<string> => {
      if (!vaultKey) {
        throw new Error('O Cofre Zero-Knowledge está bloqueado. Desbloqueie primeiro.')
      }
      if (!plaintext) return plaintext
      if (isEncryptedE2EE(plaintext)) return plaintext
      return encryptE2EE(plaintext, vaultKey)
    },
    [vaultKey]
  )

  const decryptText = useCallback(
    async (payload: string): Promise<string> => {
      if (!isEncryptedE2EE(payload)) return payload
      if (!vaultKey) {
        throw new Error('Cofre bloqueado: Chave Mestra necessária para descriptografar.')
      }
      return decryptE2EE(payload, vaultKey)
    },
    [vaultKey]
  )

  return (
    <VaultContext.Provider
      value={{
        status,
        isUnlocked: status === 'unlocked' && vaultKey !== null,
        isConfigured: status === 'locked' || status === 'unlocked',
        vaultKey,
        saltB64,
        iteracoes,
        verificadorZk,
        setupVault,
        unlockVault,
        lockVault,
        refreshVaultMetadata,
        encryptText,
        decryptText,
        isEncrypted: isEncryptedE2EE,
      }}
    >
      {children}
    </VaultContext.Provider>
  )
}

export function useVault() {
  return useContext(VaultContext)
}
