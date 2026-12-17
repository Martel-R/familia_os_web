import { supabase } from '@/lib/supabase/client'
import { sha256Hex } from '@/lib/crypto/e2ee'
import {
  DEFAULT_AVATAR_FAMILIA,
  DEFAULT_AVATAR_PESSOAL,
  MuseAvatarConfig,
  MuseEscopo,
  normalizeAvatarConfig,
} from '@/components/muse/MuseAvatar'

export const GENESIS_AUDIT_HASH =
  'GENESIS_00000000000000000000000000000000000000000000000000000000'

export interface MuseFullConfig {
  familia_id: string
  modo_ia_soberana: 'local_ollama' | 'hibrido_blindado' | 'nuvem_zero_treino'
  ollama_base_url: string
  ollama_modelo: string
  mascarar_pii: boolean
  exigir_aprovacao_acoes: boolean
  limite_aprovacao_financeira: number
  nome_agente: string
  personalidade_agente: string
  voz_preferida: string
  avatar_config: MuseAvatarConfig
  nome_muse_pessoal: string
  voz_muse_pessoal: string
  avatar_muse_pessoal: MuseAvatarConfig
}

export interface MuseMensagem {
  id: string
  papel: 'user' | 'assistant'
  conteudo: string
  escopo: MuseEscopo
  superficie?: string
  criptografado_e2ee?: boolean
  criado_em?: string
  metadados?: {
    modo_ia?: string
    pii_mascarado?: boolean
    pii_detectados?: number
    enclave?: string
    acao_pendente_id?: string
    consulta_realizada?: string
  }
}

export interface MuseAprovacao {
  id: string
  familia_id: string
  solicitante_nome?: string
  solicitante_perfil?: string
  escopo: MuseEscopo
  tipo_acao: string
  titulo_acao: string
  descricao_impacto: string
  nivel_risco: 'baixo' | 'medio' | 'alto' | string
  payload_acao?: Record<string, unknown>
  status: 'pendente' | 'aprovado' | 'recusado' | string
  decidido_por?: string
  resultado_execucao?: string
  criado_em: string
  decidido_em?: string
}

export interface MusePassoMissao {
  ordem?: number
  titulo: string
  concluido: boolean
  detalhe?: string
}

export interface MuseMissao {
  id: string
  familia_id: string
  usuario_id?: string | null
  escopo: MuseEscopo
  criado_por_nome?: string
  titulo: string
  objetivo: string
  status: string
  tipo_missao: string
  passos_json: MusePassoMissao[]
  resultado_final?: string | null
  criado_em: string
}

export interface MuseChecklistItem {
  id: string
  texto: string
  concluido: boolean
}

export interface MuseSpaceData {
  orcamento_meta: number
  orcamento_gasto: number
  checklist: MuseChecklistItem[]
  notas: string
}

export interface MuseEspaco {
  id: string
  familia_id: string
  usuario_id?: string | null
  escopo: MuseEscopo
  titulo: string
  icone: string
  cor_tema: string
  descricao?: string | null
  prompt_origem?: string | null
  criptografado_e2ee: boolean
  dados_estruturados?: Record<string, unknown>
  conteudo_e2ee?: string | null
  criado_em: string
  atualizado_em?: string
}

export interface MuseMemoria {
  id: string
  familia_id: string
  usuario_id?: string | null
  escopo: MuseEscopo
  categoria: string
  conteudo: string
  criptografado_e2ee: boolean
  origem: string
  criado_em: string
}

export interface MuseEventoAuditoria {
  id: string
  sequencia: number
  familia_id: string
  usuario_id?: string | null
  escopo: string
  evento: string
  ator: string
  resumo: string
  hash_anterior: string
  hash_atual: string
  criado_em: string
}

export interface MuseAuditVerification {
  integra: boolean
  verificadoLocalWebCrypto: boolean
  total_eventos: number
  ultimo_hash: string
  eventos_recentes: MuseEventoAuditoria[]
}

export async function fetchMuseConfig(
  familiaId: string,
  usuarioId?: string | null
): Promise<MuseFullConfig> {
  const baseDefault: MuseFullConfig = {
    familia_id: familiaId,
    modo_ia_soberana: 'hibrido_blindado',
    ollama_base_url: 'https://ollama.raevan.com.br/v1',
    ollama_modelo: 'qwen3:8b',
    mascarar_pii: true,
    exigir_aprovacao_acoes: true,
    limite_aprovacao_financeira: 100,
    nome_agente: 'Ev',
    personalidade_agente: 'estrategista_acolhedor',
    voz_preferida: 'pt-BR-Francisca',
    avatar_config: { ...DEFAULT_AVATAR_FAMILIA },
    nome_muse_pessoal: 'Ev',
    voz_muse_pessoal: 'pt-BR-Francisca',
    avatar_muse_pessoal: { ...DEFAULT_AVATAR_PESSOAL },
  }

  // Lê cache local imediato caso exista
  if (typeof window !== 'undefined') {
    try {
      const famCache = localStorage.getItem(`muse_avatar_familia:${familiaId}`)
      if (famCache) {
        const parsed = JSON.parse(famCache) as Record<string, unknown>
        if (parsed.config) {
          baseDefault.avatar_config = normalizeAvatarConfig(parsed.config, 'familia')
        }
        if (typeof parsed.nome === 'string') baseDefault.nome_agente = parsed.nome
        if (typeof parsed.voz === 'string') baseDefault.voz_preferida = parsed.voz
      }
      const pessCache = localStorage.getItem(
        `muse_avatar_pessoal:${familiaId}:${usuarioId || 'anon'}`
      )
      if (pessCache) {
        const parsed = JSON.parse(pessCache) as Record<string, unknown>
        if (parsed.config) {
          baseDefault.avatar_muse_pessoal = normalizeAvatarConfig(
            parsed.config,
            'pessoal'
          )
        }
        if (typeof parsed.nome === 'string')
          baseDefault.nome_muse_pessoal = parsed.nome
        if (typeof parsed.voz === 'string')
          baseDefault.voz_muse_pessoal = parsed.voz
      }
    } catch {}
  }

  try {
    const qs = new URLSearchParams({ familia_id: familiaId })
    if (usuarioId) qs.set('usuario_id', usuarioId)
    const res = await fetch(`/api/muse/config?${qs.toString()}`, {
      cache: 'no-store',
    })
    if (res.ok) {
      const json = (await res.json()) as Record<string, unknown>
      const cfg =
        json.config && typeof json.config === 'object'
          ? (json.config as Record<string, unknown>)
          : json
      const pess =
        json.pessoal && typeof json.pessoal === 'object'
          ? (json.pessoal as Record<string, unknown>)
          : json.perfil_pessoal && typeof json.perfil_pessoal === 'object'
          ? (json.perfil_pessoal as Record<string, unknown>)
          : json

      return {
        familia_id: familiaId,
        modo_ia_soberana:
          cfg.modo_ia_soberana === 'local_ollama' ||
          cfg.modo_ia_soberana === 'nuvem_zero_treino'
            ? cfg.modo_ia_soberana
            : 'hibrido_blindado',
        ollama_base_url:
          typeof cfg.ollama_base_url === 'string'
            ? cfg.ollama_base_url
            : baseDefault.ollama_base_url,
        ollama_modelo:
          typeof cfg.ollama_modelo === 'string'
            ? cfg.ollama_modelo
            : baseDefault.ollama_modelo,
        mascarar_pii:
          typeof cfg.mascarar_pii === 'boolean' ? cfg.mascarar_pii : true,
        exigir_aprovacao_acoes:
          typeof cfg.exigir_aprovacao_acoes === 'boolean'
            ? cfg.exigir_aprovacao_acoes
            : true,
        limite_aprovacao_financeira:
          typeof cfg.limite_aprovacao_financeira === 'number'
            ? cfg.limite_aprovacao_financeira
            : Number(cfg.limite_aprovacao_financeira) || 100,
        nome_agente:
          typeof cfg.nome_agente === 'string' &&
          cfg.nome_agente &&
          !['Muse Familiar', 'Muse da Casa', 'Meu Muse', 'Muse', 'Muse Pessoal'].includes(cfg.nome_agente)
            ? cfg.nome_agente
            : 'Ev',
        personalidade_agente:
          typeof cfg.personalidade_agente === 'string' && cfg.personalidade_agente
            ? cfg.personalidade_agente
            : baseDefault.personalidade_agente,
        voz_preferida:
          typeof cfg.voz_preferida === 'string' && cfg.voz_preferida
            ? cfg.voz_preferida
            : baseDefault.voz_preferida,
        avatar_config: normalizeAvatarConfig(
          cfg.avatar_config ?? baseDefault.avatar_config,
          'familia'
        ),
        nome_muse_pessoal:
          typeof pess.nome_muse_pessoal === 'string' &&
          pess.nome_muse_pessoal &&
          !['Muse Familiar', 'Muse da Casa', 'Meu Muse', 'Muse', 'Muse Pessoal'].includes(pess.nome_muse_pessoal)
            ? pess.nome_muse_pessoal
            : 'Ev',
        voz_muse_pessoal:
          typeof pess.voz_muse_pessoal === 'string' && pess.voz_muse_pessoal
            ? pess.voz_muse_pessoal
            : baseDefault.voz_muse_pessoal,
        avatar_muse_pessoal: normalizeAvatarConfig(
          pess.avatar_muse_pessoal ?? baseDefault.avatar_muse_pessoal,
          'pessoal'
        ),
      }
    }
  } catch {}

  // Fallback direto no Supabase
  try {
    const { data: famCfg } = await supabase
      .from('seguranca_criptografia')
      .select('*')
      .eq('familia_id', familiaId)
      .maybeSingle()

    if (famCfg) {
      if (
        famCfg.modo_ia_soberana === 'local_ollama' ||
        famCfg.modo_ia_soberana === 'hibrido_blindado' ||
        famCfg.modo_ia_soberana === 'nuvem_zero_treino'
      ) {
        baseDefault.modo_ia_soberana = famCfg.modo_ia_soberana
      }
      if (typeof famCfg.mascarar_pii === 'boolean')
        baseDefault.mascarar_pii = famCfg.mascarar_pii
      if (typeof famCfg.exigir_aprovacao_acoes === 'boolean')
        baseDefault.exigir_aprovacao_acoes = famCfg.exigir_aprovacao_acoes
      if (famCfg.limite_aprovacao_financeira !== undefined)
        baseDefault.limite_aprovacao_financeira = Number(
          famCfg.limite_aprovacao_financeira
        )
      if (famCfg.nome_agente) baseDefault.nome_agente = String(famCfg.nome_agente)
      if (famCfg.personalidade_agente)
        baseDefault.personalidade_agente = String(famCfg.personalidade_agente)
      if (famCfg.voz_preferida)
        baseDefault.voz_preferida = String(famCfg.voz_preferida)
      if (famCfg.avatar_config) {
        baseDefault.avatar_config = normalizeAvatarConfig(
          famCfg.avatar_config,
          'familia'
        )
      }
    }

    if (usuarioId) {
      const { data: uData } = await supabase
        .from('usuarios')
        .select('nome_muse_pessoal, voz_muse_pessoal, avatar_muse_pessoal')
        .eq('id', usuarioId)
        .maybeSingle()

      if (uData) {
        if (uData.nome_muse_pessoal)
          baseDefault.nome_muse_pessoal = String(uData.nome_muse_pessoal)
        if (uData.voz_muse_pessoal)
          baseDefault.voz_muse_pessoal = String(uData.voz_muse_pessoal)
        if (uData.avatar_muse_pessoal) {
          baseDefault.avatar_muse_pessoal = normalizeAvatarConfig(
            uData.avatar_muse_pessoal,
            'pessoal'
          )
        }
      }
    }
  } catch {}

  return baseDefault
}

export async function verifyAuditChainLocally(
  familiaId: string,
  eventos: MuseEventoAuditoria[]
): Promise<boolean> {
  if (eventos.length === 0) return true
  const ordenados = [...eventos].sort((a, b) => a.sequencia - b.sequencia)
  let esperadoAnterior =
    ordenados[0].sequencia === 1 ? GENESIS_AUDIT_HASH : ordenados[0].hash_anterior

  for (const ev of ordenados) {
    if (ev.hash_anterior !== esperadoAnterior) {
      return false
    }
    const payload = `${ev.hash_anterior}|${ev.familia_id || familiaId}|${ev.escopo}|${ev.evento}|${ev.ator}|${ev.resumo}`
    const calculado = await sha256Hex(payload)
    if (calculado !== ev.hash_atual) {
      return false
    }
    esperadoAnterior = ev.hash_atual
  }
  return true
}

export function buildInitialSpaceDataFromPrompt(prompt: string): {
  titulo: string
  icone: string
  cor_tema: string
  data: MuseSpaceData
} {
  const clean = prompt.trim()
  const lower = clean.toLowerCase()

  let icone = '✨'
  let cor_tema = '#6366f1'
  let checklist: string[] = [
    'Definir objetivos e prioridades principais',
    'Alinhar responsabilidades e prazos',
    'Revisar orçamento e recursos necessários',
  ]

  if (
    lower.includes('viagem') ||
    lower.includes('férias') ||
    lower.includes('ferias') ||
    lower.includes('passeio')
  ) {
    icone = '✈️'
    cor_tema = '#0ea5e9'
    checklist = [
      'Pesquisar passagens e datas ideais',
      'Reservar hospedagem para a família',
      'Separar documentos e seguro viagem',
      'Montar roteiro diário e malas',
    ]
  } else if (
    lower.includes('reforma') ||
    lower.includes('obra') ||
    lower.includes('casa') ||
    lower.includes('quarto')
  ) {
    icone = '🏡'
    cor_tema = '#10b981'
    checklist = [
      'Levantar medidas e materiais necessários',
      'Cotar 3 orçamentos com prestadores',
      'Definir cronograma da etapa inicial',
      'Acompanhar entrega e acabamento',
    ]
  } else if (
    lower.includes('festa') ||
    lower.includes('anivers') ||
    lower.includes('evento')
  ) {
    icone = '🎉'
    cor_tema = '#ec4899'
    checklist = [
      'Confirmar lista de convidados e RSVP WhatsApp',
      'Encomendar bolo, doces e cardápio',
      'Definir decoração e playlist',
      'Conferir lembranças e registros',
    ]
  } else if (
    lower.includes('finan') ||
    lower.includes('invest') ||
    lower.includes('econom') ||
    lower.includes('reserva')
  ) {
    icone = '💎'
    cor_tema = '#f59e0b'
    checklist = [
      'Mapear despesas fixas e variáveis atuais',
      'Definir meta mensal de aporte/reserva',
      'Revisar assinaturas recorrentes',
    ]
  }

  // Tenta extrair valor numérico em R$ se mencionado na frase
  let orcamento_meta = 0
  const valorMatch = clean.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d+(?:,\d{2})?)/i)
  if (valorMatch && (lower.includes('r$') || lower.includes('orçamento') || lower.includes('orcamento') || lower.includes('reais') || lower.includes('mil'))) {
    const rawNum = valorMatch[1].replace(/\./g, '').replace(',', '.')
    const parsed = parseFloat(rawNum)
    if (!Number.isNaN(parsed)) {
      orcamento_meta = lower.includes('mil') && parsed < 100 ? parsed * 1000 : parsed
    }
  }

  const titulo =
    clean.length <= 48
      ? clean.charAt(0).toUpperCase() + clean.slice(1)
      : clean.slice(0, 45).trim() + '...'

  return {
    titulo,
    icone,
    cor_tema,
    data: {
      orcamento_meta,
      orcamento_gasto: 0,
      checklist: checklist.map((texto, i) => ({
        id: `chk-${Date.now()}-${i}`,
        texto,
        concluido: false,
      })),
      notas: `Espaço gerado a partir da ideia: "${clean}"`,
    },
  }
}
