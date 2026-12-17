'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { useFamilia, DEFAULT_FAMILIA_ID } from '@/lib/tenant/FamiliaContext'

interface ContaBancaria {
  id: string
  nome: string
  instituicao?: string
  saldo_atual: number
  cor?: string
}

interface Cofrinho {
  id: string
  nome: string
  meta_valor: number
  saldo_atual: number
  icone?: string
  data_limite?: string
}

interface DespesaRecorrente {
  id: string
  nome: string
  tipo: 'emprestimo' | 'financiamento' | 'despesa_fixa' | 'assinatura'
  valor_parcela: number
  dia_vencimento: number
  total_parcelas?: number
  parcelas_pagas?: number
  saldo_devedor_total?: number
  conta_padrao_id?: string
  palavras_chave_extrato?: string
  ativo: boolean
}

interface Transacao {
  id: string
  descricao: string
  tipo: 'receita' | 'despesa_fixa' | 'despesa_variavel' | 'assinatura'
  valor: number
  data_vencimento: string
  status: 'pendente' | 'pago' | 'atrasado'
  conta_id?: string
  cofrinho_id?: string
  recorrencia_id?: string
  comprovante_url?: string
  observacoes?: string | null
  categoria?: string | null
}

interface OpenFinanceConexaoPluggy {
  id: string
  provider?: string
  instituicao?: string
  status?: string
  last_sync_at?: string | null
}

interface OpenFinanceContaCaixa {
  id: string
  nome: string
  tipo?: string
  saldo: number
  conectado_pluggy?: boolean
}

interface OpenFinanceCartaoCredito {
  id: string
  nome: string
  tipo?: string
  saldo: number
}

interface OpenFinanceResumoRemoto {
  saldo_caixa?: number
  entradas_mes?: number
  despesas_pagas_mes?: number
  despesas_projetadas_mes?: number
  patrimonio_ativos?: number
}

interface OpenFinanceStatus {
  configurado: boolean
  online: boolean
  public_url?: string
  base_url?: string
  workspace_id?: string
  last_sync_at?: string | null
  conexoes_pluggy?: OpenFinanceConexaoPluggy[]
  contas_caixa?: OpenFinanceContaCaixa[]
  cartoes_credito?: OpenFinanceCartaoCredito[]
  resumo_remoto?: OpenFinanceResumoRemoto | null
  erro?: string
}

type FiltroRapidoTransacao = 'todos' | 'entradas' | 'pagas' | 'a_pagar'

interface ItemContracheque {
  descricao: string
  tipo: string
  valor: number
}

interface ContrachequeExtraido {
  fonte_pagadora?: string
  mes_ano_referencia?: string
  data_pagamento?: string
  total_vencimentos: number
  total_descontos: number
  valor_liquido: number
  itens: ItemContracheque[]
}

interface TransacaoDocumento {
  data?: string
  descricao: string
  categoria_sugerida?: string
  tipo: string
  valor: number
  recorrencia_id?: string
}

interface DocumentoFinanceiroExtraido {
  tipo_documento: string
  instituicao?: string
  periodo_referencia?: string
  data_vencimento_fatura?: string
  valor_total?: number
  transacoes: TransacaoDocumento[]
}

function ehAvisoInformativoLimite(descricao?: string | null): boolean {
  return /(atualizar alguns limites|aumento de limite|novo limite dispon[ií]vel)/i.test(
    descricao || ''
  )
}

function limparObservacaoFinanceira(obs?: string | null): string {
  if (!obs) return ''
  return obs
    .replace(
      /\[\s*(?:SECURO_TX|PLUGGY_TX|EMAIL|FORNECEDOR|THREAD|MSG_ID|ACCOUNT_ID|ITEM_ID)\s*:[^\]]*\]/gi,
      ''
    )
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '')
    .replace(/(?:\s*[|•]\s*){2,}/g, ' • ')
    .replace(/^[\s|•:;,-]+|[\s|•:;,-]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function obterOrigemObservacao(obs?: string | null): {
  pluggySecuro: boolean
  gmail: boolean
} {
  const texto = obs || ''
  return {
    pluggySecuro: /SECURO_TX|PLUGGY|USESECURO/i.test(texto),
    gmail: /EMAIL:|GMAIL/i.test(texto),
  }
}

function formatarDataIsoBr(iso?: string | null): string {
  if (!iso) return '-'
  const base = iso.slice(0, 10)
  const partes = base.split('-')
  if (partes.length !== 3) return iso
  return `${partes[2]}/${partes[1]}/${partes[0]}`
}

const NOMES_MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

function obterUltimoDiaMes(ano: number, mes: number): number {
  if (mes === 2) {
    const bissexto = (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0
    return bissexto ? 29 : 28
  }
  return [4, 6, 9, 11].includes(mes) ? 30 : 31
}

function obterHojeBelemIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Belem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function formatarIsoSyncBelem(iso?: string | null): string {
  if (!iso) return 'Ainda não sincronizado'
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Belem',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt)
}

function construirContextoMes(prefixoAnoMes: string, hojeIsoRef = '') {
  if (!prefixoAnoMes || !/^\d{4}-\d{2}$/.test(prefixoAnoMes)) {
    return {
      hojeIso: hojeIsoRef,
      inicioMes: '',
      fimMes: '',
      prefixoMes: '',
      nomeMes: 'Mês Atual',
      rotuloLongo: 'Mês Atual',
      rotuloCurto: 'Mês Atual',
      ehMesAtual: true,
    }
  }
  const [anoStr, mesStr] = prefixoAnoMes.split('-')
  const ano = Number(anoStr)
  const mes = Number(mesStr)
  const ultimoDia = obterUltimoDiaMes(ano, mes)
  const inicioMes = `${anoStr}-${mesStr}-01`
  const fimMes = `${anoStr}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`
  const nomeMes = NOMES_MESES_PT[mes - 1] || mesStr
  const ehMesAtual = Boolean(!hojeIsoRef || hojeIsoRef.startsWith(prefixoAnoMes))
  return {
    hojeIso: hojeIsoRef,
    inicioMes,
    fimMes,
    prefixoMes: prefixoAnoMes,
    nomeMes,
    rotuloLongo: `${nomeMes} de ${anoStr}`,
    rotuloCurto: `${nomeMes.slice(0, 3)}/${anoStr.slice(2)}`,
    ehMesAtual,
  }
}

function deslocarMesPrefixo(prefixoAnoMes: string, deltaMeses: number): string {
  if (!prefixoAnoMes || !/^\d{4}-\d{2}$/.test(prefixoAnoMes)) return prefixoAnoMes
  const [anoStr, mesStr] = prefixoAnoMes.split('-')
  const totalMeses = Number(anoStr) * 12 + (Number(mesStr) - 1) + deltaMeses
  const novoAno = Math.floor(totalMeses / 12)
  const novoMes = (totalMeses % 12) + 1
  return `${String(novoAno).padStart(4, '0')}-${String(novoMes).padStart(2, '0')}`
}

export default function FinancasPage() {
  const { familiaId } = useFamilia()
  const activeFamiliaId = familiaId || DEFAULT_FAMILIA_ID

  const [hojeBelemIso, setHojeBelemIso] = useState('')
  const [mesAtualReal, setMesAtualReal] = useState('')
  const [mesSelecionado, setMesSelecionado] = useState('')
  const mesAtual = construirContextoMes(mesSelecionado, hojeBelemIso)

  const [transacoes, setTransacoes] = useState<Transacao[]>([])
  const [cofrinhos, setCofrinhos] = useState<Cofrinho[]>([])
  const [contas, setContas] = useState<ContaBancaria[]>([])
  const [recorrentes, setRecorrentes] = useState<DespesaRecorrente[]>([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)

  // Open Finance — Pluggy & UseSecuro
  const [openFinanceStatus, setOpenFinanceStatus] = useState<OpenFinanceStatus | null>(null)
  const [ultimaSyncTexto, setUltimaSyncTexto] = useState('Verificando...')
  const [carregandoOpenFinance, setCarregandoOpenFinance] = useState(true)
  const [sincronizandoOpenFinance, setSincronizandoOpenFinance] = useState<false | 'sync' | 'pluggy'>(false)
  const [feedbackOpenFinance, setFeedbackOpenFinance] = useState<{
    tipo: 'sucesso' | 'erro' | 'info'
    texto: string
  } | null>(null)
  const [modalConfigOfAberto, setModalConfigOfAberto] = useState(false)
  const [ofBaseUrl, setOfBaseUrl] = useState('https://bank.raevan.com.br')
  const [ofWorkspaceId, setOfWorkspaceId] = useState('')
  const [ofPatToken, setOfPatToken] = useState('')
  const [salvandoConfigOf, setSalvandoConfigOf] = useState(false)

  // Filtros rápidos, busca e exclusão na tabela de lançamentos
  const [filtroRapido, setFiltroRapido] = useState<FiltroRapidoTransacao>('todos')
  const [buscaTransacao, setBuscaTransacao] = useState('')
  const [excluindoTransacaoId, setExcluindoTransacaoId] = useState<string | null>(null)

  // Paginação da tabela de transações (20 registros por página)
  const ITENS_POR_PAGINA = 20
  const [paginaAtual, setPaginaAtual] = useState(1)

  // Formulário manual de transação (padrão: hoje no mês atual hidratado no useEffect)
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [tipo, setTipo] = useState<'receita' | 'despesa_fixa' | 'despesa_variavel' | 'assinatura'>('despesa_variavel')
  const [dataVencimento, setDataVencimento] = useState('')
  const [contaIdSelecionada, setContaIdSelecionada] = useState('')

  // Modal de Nova Conta Bancária
  const [modalContaAberto, setModalContaAberto] = useState(false)
  const [novaContaNome, setNovaContaNome] = useState('')
  const [novaContaInstituicao, setNovaContaInstituicao] = useState('')
  const [novaContaSaldo, setNovaContaSaldo] = useState('0')
  const [salvandoConta, setSalvandoConta] = useState(false)

  // Modal de Criação / Edição de Cofrinho
  const [modalCofrinhoCriarAberto, setModalCofrinhoCriarAberto] = useState(false)
  const [cofrinhoEditando, setCofrinhoEditando] = useState<Cofrinho | null>(null)
  const [nomeCofrinho, setNomeCofrinho] = useState('')
  const [metaCofrinho, setMetaCofrinho] = useState('')
  const [saldoInicialCofrinho, setSaldoInicialCofrinho] = useState('0')
  const [iconeCofrinho, setIconeCofrinho] = useState('🐷')
  const [dataLimiteCofrinho, setDataLimiteCofrinho] = useState('')
  const [salvandoCofrinho, setSalvandoCofrinho] = useState(false)

  // Modal de Criação / Edição de Empréstimo ou Recorrência
  const [modalRecorrenteAberto, setModalRecorrenteAberto] = useState(false)
  const [recorrenteEditando, setRecorrenteEditando] = useState<DespesaRecorrente | null>(null)
  const [nomeRec, setNomeRec] = useState('')
  const [tipoRec, setTipoRec] = useState<'emprestimo' | 'financiamento' | 'despesa_fixa' | 'assinatura'>('emprestimo')
  const [valorParcelaRec, setValorParcelaRec] = useState('')
  const [diaVencimentoRec, setDiaVencimentoRec] = useState('10')
  const [totalParcelasRec, setTotalParcelasRec] = useState('36')
  const [parcelasPagasRec, setParcelasPagasRec] = useState('0')
  const [saldoDevedorRec, setSaldoDevedorRec] = useState('')
  const [contaPadraoRecId, setContaPadraoRecId] = useState('')
  const [palavrasChaveRec, setPalavrasChaveRec] = useState('')
  const [salvandoRecorrente, setSalvandoRecorrente] = useState(false)

  // Modal de Operação em Cofrinho (Aporte / Resgate)
  const [cofrinhoOperacao, setCofrinhoOperacao] = useState<{ cofre: Cofrinho; tipo: 'deposito' | 'resgate' } | null>(null)
  const [valorAporte, setValorAporte] = useState('')
  const [contaAporteId, setContaAporteId] = useState('')
  const [salvandoAporte, setSalvandoAporte] = useState(false)

  // Modal de Importação de Contracheque
  const [modalContrachequeAberto, setModalContrachequeAberto] = useState(false)
  const [arquivoContracheque, setArquivoContracheque] = useState<File | null>(null)
  const [analisandoIA, setAnalisandoIA] = useState(false)
  const [dadosContracheque, setDadosContracheque] = useState<ContrachequeExtraido | null>(null)
  const [contaContrachequeId, setContaContrachequeId] = useState('')
  const [salvandoContracheque, setSalvandoContracheque] = useState(false)

  // Modal de Importação de Extrato Bancário / Fatura de Cartão
  const [modalDocAberto, setModalDocAberto] = useState(false)
  const [arquivoDoc, setArquivoDoc] = useState<File | null>(null)
  const [analisandoDoc, setAnalisandoDoc] = useState(false)
  const [dadosDoc, setDadosDoc] = useState<DocumentoFinanceiroExtraido | null>(null)
  const [contaDocId, setContaDocId] = useState('')
  const [transacoesSelecionadas, setTransacoesSelecionadas] = useState<number[]>([])
  const [salvandoDoc, setSalvandoDoc] = useState(false)

  // Modal de Edição de Transação
  const [transacaoEditando, setTransacaoEditando] = useState<Transacao | null>(null)
  const [editDescricao, setEditDescricao] = useState('')
  const [editValor, setEditValor] = useState('')
  const [editTipo, setEditTipo] = useState<'receita' | 'despesa_fixa' | 'despesa_variavel' | 'assinatura'>('despesa_variavel')
  const [editDataVencimento, setEditDataVencimento] = useState('')
  const [editStatus, setEditStatus] = useState<'pendente' | 'pago' | 'atrasado'>('pendente')
  const [editContaId, setEditContaId] = useState('')
  const [salvandoEdicao, setSalvandoEdicao] = useState(false)

  const carregarStatusOpenFinance = useCallback(async (famId: string) => {
    try {
      setCarregandoOpenFinance(true)
      const res = await fetch(
        `/api/muse/finance/openfinance/status?familia_id=${encodeURIComponent(famId)}`,
        { cache: 'no-store' }
      )
      const texto = await res.text()
      let json: OpenFinanceStatus | null = null
      try {
        json = JSON.parse(texto)
      } catch {
        json = null
      }

      if (res.ok && json) {
        setOpenFinanceStatus(json)
        const syncIso =
          json.last_sync_at ||
          (Array.isArray(json.conexoes_pluggy)
            ? json.conexoes_pluggy.find((c) => c.last_sync_at)?.last_sync_at
            : null) ||
          null
        setUltimaSyncTexto(formatarIsoSyncBelem(syncIso))
        if (json.public_url || json.base_url) {
          setOfBaseUrl(json.public_url || json.base_url || 'https://bank.raevan.com.br')
        }
        if (json.workspace_id) {
          setOfWorkspaceId(json.workspace_id)
        }
      } else {
        setOpenFinanceStatus({
          configurado: false,
          online: false,
          public_url: 'https://bank.raevan.com.br',
        })
        setUltimaSyncTexto('Indisponível')
      }
    } catch (err) {
      console.error('Falha ao consultar status Open Finance:', err)
      setOpenFinanceStatus({
        configurado: false,
        online: false,
        public_url: 'https://bank.raevan.com.br',
      })
      setUltimaSyncTexto('Indisponível')
    } finally {
      setCarregandoOpenFinance(false)
    }
  }, [])

  const carregarDados = async (mesAlvoParam?: string) => {
    try {
      setCarregando(true)

      const hojeIso = hojeBelemIso || obterHojeBelemIso()
      const prefixoReal = hojeIso.slice(0, 7)
      if (!hojeBelemIso) setHojeBelemIso(hojeIso)
      if (!mesAtualReal) setMesAtualReal(prefixoReal)

      const mesEfetivo = mesAlvoParam || mesSelecionado || prefixoReal
      if (mesEfetivo !== mesSelecionado) {
        setMesSelecionado(mesEfetivo)
      }
      const ctxMes = construirContextoMes(mesEfetivo, hojeIso)
      setDataVencimento((prev) => prev || (ctxMes.ehMesAtual ? hojeIso : ctxMes.inicioMes))

      const [{ data: contasData }, { data: cofrinhosData }, { data: recData }, { data: transacoesData }] =
        await Promise.all([
          supabase.from('contas_bancarias').select('*').order('nome', { ascending: true }),
          supabase.from('cofrinhos').select('*').order('nome', { ascending: true }),
          supabase.from('despesas_recorrentes').select('*').order('nome', { ascending: true }),
          supabase
            .from('transacoes_financeiras')
            .select('*')
            .gte('data_vencimento', ctxMes.inicioMes)
            .lte('data_vencimento', ctxMes.fimMes)
            .order('data_vencimento', { ascending: true }),
        ])

      if (contasData) {
        setContas(contasData)
        if (contasData.length > 0) {
          if (!contaIdSelecionada) setContaIdSelecionada(contasData[0].id)
          if (!contaAporteId) setContaAporteId(contasData[0].id)
          if (!contaContrachequeId) setContaContrachequeId(contasData[0].id)
          if (!contaDocId) setContaDocId(contasData[0].id)
          if (!contaPadraoRecId) setContaPadraoRecId(contasData[0].id)
        }
      }

      if (cofrinhosData) {
        setCofrinhos(cofrinhosData)
      }

      if (recData) {
        setRecorrentes(recData)
      }

      if (transacoesData) {
        setTransacoes(transacoesData)
      }
    } catch (err) {
      console.error('Falha ao carregar dados financeiros:', err)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    const hojeIso = obterHojeBelemIso()
    const prefixoReal = hojeIso.slice(0, 7)
    setHojeBelemIso(hojeIso)
    setMesAtualReal(prefixoReal)
    setMesSelecionado(prefixoReal)
    carregarDados(prefixoReal)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    carregarStatusOpenFinance(activeFamiliaId)
  }, [activeFamiliaId, carregarStatusOpenFinance])

  const handleTrocarMes = async (novoPrefixoMes: string) => {
    if (!novoPrefixoMes || novoPrefixoMes === mesSelecionado) return
    setMesSelecionado(novoPrefixoMes)
    setPaginaAtual(1)
    await carregarDados(novoPrefixoMes)
  }

  const handleSincronizarOpenFinance = async (triggerPluggy: boolean) => {
    if (sincronizandoOpenFinance) return
    const hojeIso = hojeBelemIso || obterHojeBelemIso()
    const mesAlvo = mesSelecionado || hojeIso.slice(0, 7)

    setSincronizandoOpenFinance(triggerPluggy ? 'pluggy' : 'sync')
    setFeedbackOpenFinance(null)
    try {
      const res = await fetch('/api/muse/finance/openfinance/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familia_id: activeFamiliaId,
          mes: mesAlvo,
          trigger_pluggy: triggerPluggy,
        }),
      })
      const texto = await res.text()
      let json: any = {}
      try {
        json = JSON.parse(texto)
      } catch {
        json = { error: texto }
      }

      if (!res.ok || json.sucesso === false) {
        throw new Error(
          json.mensagem || json.detail || json.error || `Falha na sincronização (${res.status})`
        )
      }

      const resumoSync =
        json.mensagem ||
        `Sincronização concluída (${json.mes || mesAlvo}): ${json.novas_transacoes ?? 0} novas transações, ${json.transacoes_atualizadas ?? 0} atualizadas e ${json.contas_sincronizadas ?? 0} contas sincronizadas.`

      setFeedbackOpenFinance({
        tipo: 'sucesso',
        texto: resumoSync,
      })

      await Promise.all([
        carregarDados(mesAlvo),
        carregarStatusOpenFinance(activeFamiliaId),
      ])
    } catch (err: any) {
      setFeedbackOpenFinance({
        tipo: 'erro',
        texto: err?.message || 'Erro ao sincronizar com Pluggy / UseSecuro.',
      })
    } finally {
      setSincronizandoOpenFinance(false)
    }
  }

  const handleSalvarConfigOpenFinance = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ofBaseUrl.trim() || salvandoConfigOf) return

    setSalvandoConfigOf(true)
    setFeedbackOpenFinance(null)
    try {
      const res = await fetch('/api/muse/finance/openfinance/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          familia_id: activeFamiliaId,
          base_url: ofBaseUrl.trim(),
          workspace_id: ofWorkspaceId.trim(),
          pat_token: ofPatToken.trim(),
        }),
      })
      const texto = await res.text()
      let json: any = {}
      try {
        json = JSON.parse(texto)
      } catch {
        json = { error: texto }
      }

      if (!res.ok || json.sucesso === false) {
        throw new Error(
          json.mensagem || json.detail || json.error || `Erro ao salvar configuração (${res.status})`
        )
      }

      setModalConfigOfAberto(false)
      setOfPatToken('')
      setFeedbackOpenFinance({
        tipo: 'sucesso',
        texto: json.mensagem || 'Conexão Open Finance (UseSecuro / Pluggy) configurada com sucesso!',
      })
      await carregarStatusOpenFinance(activeFamiliaId)
    } catch (err: any) {
      setFeedbackOpenFinance({
        tipo: 'erro',
        texto: err?.message || 'Falha ao salvar configuração Open Finance.',
      })
    } finally {
      setSalvandoConfigOf(false)
    }
  }

  // Lançamentos válidos do mês selecionado (ignorando avisos informativos de limite bancário)
  const transacoesMesAtual = transacoes.filter(
    (t) =>
      (!mesAtual.prefixoMes || (t.data_vencimento || '').startsWith(mesAtual.prefixoMes)) &&
      !ehAvisoInformativoLimite(t.descricao)
  )

  const contasPendentesMesNomes = transacoesMesAtual
    .filter((t) => t.tipo !== 'receita' && t.status !== 'pago')
    .map((t) => limparObservacaoFinanceira(t.descricao) || t.descricao)

  const resumoMesAtual = transacoesMesAtual.reduce(
    (acc, t) => {
      const v = Number(t.valor) || 0
      if (t.tipo === 'receita') {
        acc.receitas += v
        acc.qtdEntradas += 1
      } else {
        acc.despesasTotal += v
        if (t.status === 'pago') {
          acc.despesasPagas += v
          acc.qtdPagas += 1
        } else {
          acc.despesasPendentes += v
          acc.qtdPendentes += 1
        }
      }
      return acc
    },
    {
      receitas: 0,
      despesasTotal: 0,
      despesasPagas: 0,
      despesasPendentes: 0,
      qtdEntradas: 0,
      qtdPagas: 0,
      qtdPendentes: 0,
    }
  )
  const saldoMesAtual = resumoMesAtual.receitas - resumoMesAtual.despesasTotal

  // Aplicação dos filtros rápidos + busca por descrição na tabela
  const termoBuscaLower = buscaTransacao.trim().toLowerCase()
  const transacoesFiltradas = transacoesMesAtual.filter((t) => {
    if (filtroRapido === 'entradas' && t.tipo !== 'receita') return false
    if (filtroRapido === 'pagas' && (t.tipo === 'receita' || t.status !== 'pago')) return false
    if (filtroRapido === 'a_pagar' && (t.tipo === 'receita' || t.status === 'pago')) return false

    if (termoBuscaLower) {
      const descLimpa = (limparObservacaoFinanceira(t.descricao) || t.descricao || '').toLowerCase()
      const obsLimpa = limparObservacaoFinanceira(t.observacoes).toLowerCase()
      const contaNome = (contas.find((c) => c.id === t.conta_id)?.nome || '').toLowerCase()
      if (
        !descLimpa.includes(termoBuscaLower) &&
        !obsLimpa.includes(termoBuscaLower) &&
        !contaNome.includes(termoBuscaLower)
      ) {
        return false
      }
    }
    return true
  })

  // Cálculo da Paginação sobre os lançamentos filtrados
  const totalPaginas = Math.ceil(transacoesFiltradas.length / ITENS_POR_PAGINA) || 1
  const paginaSegura = Math.min(paginaAtual, totalPaginas)
  const indiceInicio = (paginaSegura - 1) * ITENS_POR_PAGINA
  const transacoesPaginadas = transacoesFiltradas.slice(indiceInicio, indiceInicio + ITENS_POR_PAGINA)

  // Métricas derivadas do status Open Finance
  const conexoesPluggyLista = Array.isArray(openFinanceStatus?.conexoes_pluggy)
    ? openFinanceStatus!.conexoes_pluggy!
    : []
  const conexoesPluggyAtivas = conexoesPluggyLista.filter(
    (c) => !c.status || ['active', 'updated', 'ok', 'connected', 'online'].includes(c.status.toLowerCase())
  )
  const qtdConexoesPluggy = conexoesPluggyAtivas.length || conexoesPluggyLista.length
  const contasCaixaOF = Array.isArray(openFinanceStatus?.contas_caixa)
    ? openFinanceStatus!.contas_caixa!
    : []
  const cartoesCreditoOF = Array.isArray(openFinanceStatus?.cartoes_credito)
    ? openFinanceStatus!.cartoes_credito!
    : []
  const saldoCaixaOF =
    openFinanceStatus?.resumo_remoto?.saldo_caixa ??
    contasCaixaOF.reduce((acc, c) => acc + (Number(c.saldo) || 0), 0)
  const totalFaturasCartoesOF = cartoesCreditoOF.reduce(
    (acc, c) => acc + Math.abs(Number(c.saldo) || 0),
    0
  )
  const urlPainelUseSecuro = openFinanceStatus?.public_url || 'https://bank.raevan.com.br'

  // Cadastrar Nova Conta Bancária
  const handleCriarConta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!novaContaNome.trim() || salvandoConta) return

    setSalvandoConta(true)
    try {
      const nova = {
        nome: novaContaNome,
        instituicao: novaContaInstituicao || 'Banco / Carteira',
        saldo_atual: parseFloat(novaContaSaldo) || 0,
      }

      const { data, error } = await supabase
        .from('contas_bancarias')
        .insert([nova])
        .select()

      if (error) {
        alert('Erro ao criar conta: ' + error.message)
      } else if (data) {
        setContas([...contas, data[0]])
        setNovaContaNome('')
        setNovaContaInstituicao('')
        setNovaContaSaldo('0')
        setModalContaAberto(false)
      }
    } finally {
      setSalvandoConta(false)
    }
  }

  // Criar ou Editar Cofrinho
  const iniciarCriacaoCofrinho = () => {
    setCofrinhoEditando(null)
    setNomeCofrinho('')
    setMetaCofrinho('')
    setSaldoInicialCofrinho('0')
    setIconeCofrinho('🐷')
    setDataLimiteCofrinho('')
    setModalCofrinhoCriarAberto(true)
  }

  const iniciarEdicaoCofrinho = (c: Cofrinho) => {
    setCofrinhoEditando(c)
    setNomeCofrinho(c.nome)
    setMetaCofrinho(String(c.meta_valor))
    setSaldoInicialCofrinho(String(c.saldo_atual || 0))
    setIconeCofrinho(c.icone || '🐷')
    setDataLimiteCofrinho(c.data_limite || '')
    setModalCofrinhoCriarAberto(true)
  }

  const handleSalvarCofrinho = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nomeCofrinho.trim() || !metaCofrinho || salvandoCofrinho) return

    setSalvandoCofrinho(true)
    try {
      const meta = parseFloat(metaCofrinho)

      if (cofrinhoEditando) {
        const { error } = await supabase
          .from('cofrinhos')
          .update({
            nome: nomeCofrinho,
            meta_valor: meta,
            icone: iconeCofrinho || '🐷',
            data_limite: dataLimiteCofrinho || null,
          })
          .eq('id', cofrinhoEditando.id)

        if (error) throw error
      } else {
        const { error } = await supabase.from('cofrinhos').insert([
          {
            nome: nomeCofrinho,
            meta_valor: meta,
            saldo_atual: parseFloat(saldoInicialCofrinho) || 0,
            icone: iconeCofrinho || '🐷',
            data_limite: dataLimiteCofrinho || null,
          },
        ])

        if (error) throw error
      }

      await carregarDados()
      setModalCofrinhoCriarAberto(false)
      alert(`Cofrinho ${cofrinhoEditando ? 'atualizado' : 'criado'} com sucesso!`)
    } catch (err: any) {
      alert('Erro ao salvar cofrinho: ' + err.message)
    } finally {
      setSalvandoCofrinho(false)
    }
  }

  const excluirCofrinho = async (id: string, nome: string) => {
    if (!confirm(`Deseja realmente excluir o cofrinho "${nome}"? Todo o histórico de aportes e metas deste cofrinho será removido.`)) {
      return
    }

    try {
      const { error } = await supabase.from('cofrinhos').delete().eq('id', id)
      if (error) {
        alert('Erro ao excluir cofrinho: ' + error.message)
      } else {
        setCofrinhos(cofrinhos.filter((c) => c.id !== id))
        alert('Cofrinho excluído com sucesso!')
      }
    } catch (err: any) {
      alert('Erro ao excluir cofrinho: ' + err.message)
    }
  }

  // Criar ou Editar Empréstimo / Recorrência
  const iniciarCriacaoRecorrente = () => {
    setRecorrenteEditando(null)
    setNomeRec('')
    setTipoRec('emprestimo')
    setValorParcelaRec('')
    setDiaVencimentoRec('10')
    setTotalParcelasRec('36')
    setParcelasPagasRec('0')
    setSaldoDevedorRec('')
    setPalavrasChaveRec('')
    setModalRecorrenteAberto(true)
  }

  const iniciarEdicaoRecorrente = (r: DespesaRecorrente) => {
    setRecorrenteEditando(r)
    setNomeRec(r.nome)
    setTipoRec(r.tipo)
    setValorParcelaRec(String(r.valor_parcela))
    setDiaVencimentoRec(String(r.dia_vencimento))
    setTotalParcelasRec(r.total_parcelas ? String(r.total_parcelas) : '')
    setParcelasPagasRec(String(r.parcelas_pagas || 0))
    setSaldoDevedorRec(r.saldo_devedor_total ? String(r.saldo_devedor_total) : '')
    setContaPadraoRecId(r.conta_padrao_id || '')
    setPalavrasChaveRec(r.palavras_chave_extrato || '')
    setModalRecorrenteAberto(true)
  }

  const handleSalvarRecorrente = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nomeRec.trim() || !valorParcelaRec || salvandoRecorrente) return

    setSalvandoRecorrente(true)
    try {
      const payload: any = {
        nome: nomeRec,
        tipo: tipoRec,
        valor_parcela: parseFloat(valorParcelaRec),
        dia_vencimento: parseInt(diaVencimentoRec) || 10,
        total_parcelas: totalParcelasRec ? parseInt(totalParcelasRec) : null,
        parcelas_pagas: parseInt(parcelasPagasRec) || 0,
        saldo_devedor_total: saldoDevedorRec ? parseFloat(saldoDevedorRec) : null,
        conta_padrao_id: contaPadraoRecId || null,
        palavras_chave_extrato: palavrasChaveRec || null,
        ativo: true,
      }

      if (recorrenteEditando) {
        const { error } = await supabase
          .from('despesas_recorrentes')
          .update(payload)
          .eq('id', recorrenteEditando.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from('despesas_recorrentes')
          .insert([payload])
        if (error) throw error
      }

      await carregarDados()
      setModalRecorrenteAberto(false)
      alert(`Compromisso ${recorrenteEditando ? 'atualizado' : 'cadastrado'} com sucesso!`)
    } catch (err: any) {
      alert('Erro ao salvar compromisso recorrente: ' + err.message)
    } finally {
      setSalvandoRecorrente(false)
    }
  }

  const excluirRecorrente = async (id: string, nome: string) => {
    if (!confirm(`Deseja realmente excluir o controle de "${nome}"?`)) return
    try {
      const { error } = await supabase.from('despesas_recorrentes').delete().eq('id', id)
      if (error) throw error
      setRecorrentes(recorrentes.filter((r) => r.id !== id))
    } catch (err: any) {
      alert('Erro ao excluir: ' + err.message)
    }
  }

  const quitarParcelaManual = async (r: DespesaRecorrente) => {
    const proxParcela = (r.parcelas_pagas || 0) + 1
    if (!confirm(`Confirmar o pagamento da parcela ${proxParcela}/${r.total_parcelas || '?'} de R$ ${Number(r.valor_parcela).toFixed(2)} para "${r.nome}"?`)) {
      return
    }

    try {
      const novoPagas = (r.parcelas_pagas || 0) + 1
      const novoSaldoDevedor = r.saldo_devedor_total
        ? Math.max(0, Number(r.saldo_devedor_total) - Number(r.valor_parcela))
        : null

      await supabase
        .from('despesas_recorrentes')
        .update({
          parcelas_pagas: novoPagas,
          saldo_devedor_total: novoSaldoDevedor,
        })
        .eq('id', r.id)

      const hoje = hojeBelemIso || obterHojeBelemIso()
      await supabase.from('transacoes_financeiras').insert([
        {
          descricao: `Parcela ${novoPagas}/${r.total_parcelas || '?'} - ${r.nome}`,
          tipo: 'despesa_fixa',
          valor: r.valor_parcela,
          data_vencimento: hoje,
          data_pagamento: hoje,
          status: 'pago',
          conta_id: r.conta_padrao_id || null,
          recorrencia_id: r.id,
        },
      ])

      if (r.conta_padrao_id) {
        const contaAlvo = contas.find((c) => c.id === r.conta_padrao_id)
        if (contaAlvo) {
          await supabase
            .from('contas_bancarias')
            .update({
              saldo_atual: Number(contaAlvo.saldo_atual || 0) - Number(r.valor_parcela),
            })
            .eq('id', contaAlvo.id)
        }
      }

      await carregarDados()
      alert(`Parcela ${novoPagas} de ${r.nome} quitada com sucesso!`)
    } catch (err: any) {
      alert('Erro ao quitar parcela: ' + err.message)
    }
  }

  // Operação em Cofrinho (Aporte ou Resgate)
  const handleAporteCofrinho = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cofrinhoOperacao || !valorAporte || salvandoAporte) return

    const val = parseFloat(valorAporte)
    if (isNaN(val) || val <= 0) {
      alert('Informe um valor válido.')
      return
    }

    setSalvandoAporte(true)
    try {
      const { cofre, tipo } = cofrinhoOperacao
      const novoSaldoCofre =
        tipo === 'deposito'
          ? Number(cofre.saldo_atual || 0) + val
          : Math.max(0, Number(cofre.saldo_atual || 0) - val)

      const { error: errCofre } = await supabase
        .from('cofrinhos')
        .update({ saldo_atual: novoSaldoCofre })
        .eq('id', cofre.id)

      if (errCofre) throw errCofre

      if (contaAporteId) {
        const contaAlvo = contas.find((c) => c.id === contaAporteId)
        if (contaAlvo) {
          const novoSaldoConta =
            tipo === 'deposito'
              ? Number(contaAlvo.saldo_atual || 0) - val
              : Number(contaAlvo.saldo_atual || 0) + val

          await supabase
            .from('contas_bancarias')
            .update({ saldo_atual: novoSaldoConta })
            .eq('id', contaAlvo.id)
        }
      }

      await supabase.from('cofrinhos_aportes').insert([
        {
          cofrinho_id: cofre.id,
          conta_id: contaAporteId || null,
          tipo,
          valor: val,
          descricao:
            tipo === 'deposito'
              ? `Aporte para ${cofre.nome}`
              : `Resgate de ${cofre.nome}`,
        },
      ])

      const hoje = hojeBelemIso || obterHojeBelemIso()
      await supabase.from('transacoes_financeiras').insert([
        {
          descricao:
            tipo === 'deposito'
              ? `Aporte Cofrinho: ${cofre.nome}`
              : `Resgate Cofrinho: ${cofre.nome}`,
          tipo: tipo === 'deposito' ? 'despesa_variavel' : 'receita',
          valor: val,
          data_vencimento: hoje,
          data_pagamento: hoje,
          status: 'pago',
          conta_id: contaAporteId || null,
          cofrinho_id: cofre.id,
        },
      ])

      await carregarDados()
      setCofrinhoOperacao(null)
      setValorAporte('')
      alert(`Operação de ${tipo === 'deposito' ? 'depósito' : 'resgate'} realizada com sucesso!`)
    } catch (err: any) {
      alert('Erro na operação do cofrinho: ' + err.message)
    } finally {
      setSalvandoAporte(false)
    }
  }

  // Lançamento Manual de Transação
  const handleAdicionar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!descricao || !valor || !dataVencimento || salvando) return

    setSalvando(true)
    try {
      const val = parseFloat(valor)
      const novaTransacao = {
        descricao,
        tipo,
        valor: val,
        data_vencimento: dataVencimento,
        status: 'pendente' as const,
        conta_id: contaIdSelecionada || null,
      }

      const { data, error } = await supabase
        .from('transacoes_financeiras')
        .insert([novaTransacao])
        .select()

      if (error) {
        alert('Erro ao salvar no Supabase: ' + error.message)
      } else if (data) {
        if (contaIdSelecionada) {
          const contaAlvo = contas.find((c) => c.id === contaIdSelecionada)
          if (contaAlvo) {
            const delta = tipo === 'receita' ? val : -val
            await supabase
              .from('contas_bancarias')
              .update({ saldo_atual: Number(contaAlvo.saldo_atual || 0) + delta })
              .eq('id', contaAlvo.id)
          }
        }

        await carregarDados()
        setDescricao('')
        setValor('')
        setDataVencimento('')
      }
    } catch (err: any) {
      alert('Erro inesperado: ' + err.message)
    } finally {
      setSalvando(false)
    }
  }

  // Edição e Exclusão de Transação
  const iniciarEdicao = (t: Transacao) => {
    setTransacaoEditando(t)
    setEditDescricao(t.descricao)
    setEditValor(String(t.valor))
    setEditTipo(t.tipo)
    setEditDataVencimento(t.data_vencimento)
    setEditStatus(t.status)
    setEditContaId(t.conta_id || '')
  }

  const salvarEdicaoFinal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!transacaoEditando || !editDescricao || !editValor || !editDataVencimento || salvandoEdicao) return

    setSalvandoEdicao(true)
    try {
      const atualizacao = {
        descricao: editDescricao,
        valor: parseFloat(editValor),
        tipo: editTipo,
        data_vencimento: editDataVencimento,
        status: editStatus,
        conta_id: editContaId || null,
      }

      const { data, error } = await supabase
        .from('transacoes_financeiras')
        .update(atualizacao)
        .eq('id', transacaoEditando.id)
        .select()

      if (error) {
        alert('Erro ao atualizar: ' + error.message)
      } else if (data) {
        await carregarDados()
        setTransacaoEditando(null)
      }
    } finally {
      setSalvandoEdicao(false)
    }
  }

  const excluirTransacao = async (id: string, descricaoItem?: string) => {
    const rotulo = limparObservacaoFinanceira(descricaoItem) || descricaoItem || 'este lançamento financeiro'
    if (!confirm(`Deseja realmente excluir "${rotulo}"?`)) return

    setExcluindoTransacaoId(id)
    try {
      const { error } = await supabase
        .from('transacoes_financeiras')
        .delete()
        .eq('id', id)

      if (error) {
        alert('Erro ao excluir: ' + error.message)
      } else {
        setTransacoes((prev) => prev.filter((item) => item.id !== id))
      }
    } catch (err: any) {
      alert('Erro ao excluir: ' + err.message)
    } finally {
      setExcluindoTransacaoId(null)
    }
  }

  // Importar Contracheque
  const analisarContrachequeIA = async () => {
    if (!arquivoContracheque || analisandoIA) return

    setAnalisandoIA(true)
    try {
      const formData = new FormData()
      formData.append('file', arquivoContracheque)

      const response = await fetch('/api/ocr/payslip', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error(`Falha no OCR (${response.status})`)
      }

      const resultado: ContrachequeExtraido = await response.json()
      setDadosContracheque(resultado)
    } catch (err: any) {
      alert('Erro ao processar contracheque: ' + err.message)
    } finally {
      setAnalisandoIA(false)
    }
  }

  const salvarContrachequeFinal = async () => {
    if (!dadosContracheque || !arquivoContracheque || salvandoContracheque) return

    setSalvandoContracheque(true)
    try {
      const extensao = arquivoContracheque.name.split('.').pop() || 'pdf'
      const nomeArquivo = `contracheques/${Date.now()}_contracheque.${extensao}`

      await supabase.storage
        .from('familia-os-documentos')
        .upload(nomeArquivo, arquivoContracheque)

      const { data: urlDataContracheque } = supabase.storage
        .from('familia-os-documentos')
        .getPublicUrl(nomeArquivo)

      const competencia = dadosContracheque.mes_ano_referencia || 'Competência Recente'
      const fonte = dadosContracheque.fonte_pagadora || 'Empregador'
      const hoje = hojeBelemIso || obterHojeBelemIso()

      const novaReceita = {
        descricao: `Salário Líquido - ${competencia} (${fonte})`,
        tipo: 'receita' as const,
        valor: dadosContracheque.valor_liquido,
        data_vencimento: dadosContracheque.data_pagamento || hoje,
        data_pagamento: dadosContracheque.data_pagamento || hoje,
        status: 'pago' as const,
        conta_id: contaContrachequeId || null,
        comprovante_url: urlDataContracheque?.publicUrl || null,
        observacoes: `Bruto: R$ ${dadosContracheque.total_vencimentos.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} | Descontos: R$ ${dadosContracheque.total_descontos.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} | Arquivo: ${nomeArquivo}`,
      }

      await supabase.from('transacoes_financeiras').insert([novaReceita])

      if (contaContrachequeId) {
        const contaAlvo = contas.find((c) => c.id === contaContrachequeId)
        if (contaAlvo) {
          await supabase
            .from('contas_bancarias')
            .update({
              saldo_atual: Number(contaAlvo.saldo_atual || 0) + dadosContracheque.valor_liquido,
            })
            .eq('id', contaAlvo.id)
        }
      }

      await carregarDados()
      setModalContrachequeAberto(false)
      setArquivoContracheque(null)
      setDadosContracheque(null)
      alert('Contracheque lançado e creditado na conta com sucesso!')
    } catch (err: any) {
      alert('Erro ao finalizar contracheque: ' + err.message)
    } finally {
      setSalvandoContracheque(false)
    }
  }

  // Importar Extrato Bancário ou Fatura de Cartão (com Conciliação Inteligente de Empréstimos)
  const analisarDocumentoIA = async () => {
    if (!arquivoDoc || analisandoDoc) return

    setAnalisandoDoc(true)
    try {
      const formData = new FormData()
      formData.append('file', arquivoDoc)

      const response = await fetch('/api/ocr/financial-doc', {
        method: 'POST',
        body: formData,
      })

      if (!response.ok) {
        throw new Error(`Falha no processamento (${response.status})`)
      }

      const resultado: DocumentoFinanceiroExtraido = await response.json()

      if (resultado.transacoes && recorrentes.length > 0) {
        resultado.transacoes = resultado.transacoes.map((t) => {
          const match = recorrentes.find((r) => {
            const descLower = t.descricao.toLowerCase()
            const nomeLower = r.nome.toLowerCase()

            const matchNome = descLower.includes(nomeLower)
            const matchKeywords = r.palavras_chave_extrato
              ? r.palavras_chave_extrato
                  .toLowerCase()
                  .split(',')
                  .some((kw) => kw.trim() && descLower.includes(kw.trim()))
              : false

            const matchValor = Math.abs(t.valor - Number(r.valor_parcela)) < 1.0
            return (matchNome || matchKeywords) && (matchValor || t.tipo === 'despesa')
          })

          if (match) {
            const prox = (match.parcelas_pagas || 0) + 1
            return {
              ...t,
              recorrencia_id: match.id,
              descricao: `[Conciliado: ${match.nome} - Parc. ${prox}/${match.total_parcelas || '?'}] ${t.descricao}`,
            }
          }
          return t
        })
      }

      setDadosDoc(resultado)
      setTransacoesSelecionadas(resultado.transacoes.map((_, idx) => idx))
    } catch (err: any) {
      alert('Erro ao analisar documento com IA: ' + err.message)
    } finally {
      setAnalisandoDoc(false)
    }
  }

  const toggleTransacaoSelecionada = (idx: number) => {
    if (transacoesSelecionadas.includes(idx)) {
      setTransacoesSelecionadas(transacoesSelecionadas.filter((i) => i !== idx))
    } else {
      setTransacoesSelecionadas([...transacoesSelecionadas, idx])
    }
  }

  const salvarDocumentoFinal = async () => {
    if (!dadosDoc || !arquivoDoc || salvandoDoc || transacoesSelecionadas.length === 0) return

    setSalvandoDoc(true)
    try {
      const extensao = arquivoDoc.name.split('.').pop() || 'pdf'
      const pasta = dadosDoc.tipo_documento === 'fatura_cartao' ? 'faturas' : 'extratos'
      const nomeArquivo = `${pasta}/${Date.now()}_${dadosDoc.tipo_documento}.${extensao}`

      await supabase.storage
        .from('familia-os-documentos')
        .upload(nomeArquivo, arquivoDoc)

      const { data: urlDataDoc } = supabase.storage
        .from('familia-os-documentos')
        .getPublicUrl(nomeArquivo)

      const transacoesParaInserir = dadosDoc.transacoes
        .filter((_, idx) => transacoesSelecionadas.includes(idx))
        .map((t) => {
          const hoje = hojeBelemIso || obterHojeBelemIso()
          const isFatura = dadosDoc.tipo_documento === 'fatura_cartao'
          const dataVenc = isFatura
            ? dadosDoc.data_vencimento_fatura || hoje
            : t.data || hoje

          return {
            descricao: isFatura ? `[Cartão] ${t.descricao}` : t.descricao,
            tipo: (t.tipo === 'receita' ? 'receita' : 'despesa_variavel') as any,
            valor: Math.abs(t.valor),
            data_vencimento: dataVenc,
            data_pagamento: isFatura ? null : t.data || hoje,
            status: (isFatura ? 'pendente' : 'pago') as any,
            conta_id: contaDocId || null,
            recorrencia_id: t.recorrencia_id || null,
            comprovante_url: urlDataDoc?.publicUrl || null,
            observacoes: `Importado via OCR (${dadosDoc.instituicao || 'Documento'}) | Anexo: ${nomeArquivo}`,
          }
        })

      const { error: erroInsert } = await supabase
        .from('transacoes_financeiras')
        .insert(transacoesParaInserir)

      if (erroInsert) throw erroInsert

      for (const t of transacoesParaInserir) {
        if (t.recorrencia_id) {
          const recAlvo = recorrentes.find((r) => r.id === t.recorrencia_id)
          if (recAlvo) {
            const novoPagas = (recAlvo.parcelas_pagas || 0) + 1
            const novoSaldo = recAlvo.saldo_devedor_total
              ? Math.max(0, Number(recAlvo.saldo_devedor_total) - t.valor)
              : null

            await supabase
              .from('despesas_recorrentes')
              .update({
                parcelas_pagas: novoPagas,
                saldo_devedor_total: novoSaldo,
              })
              .eq('id', recAlvo.id)
          }
        }
      }

      if (contaDocId && dadosDoc.tipo_documento === 'extrato_bancario') {
        const delta = transacoesParaInserir.reduce((acc, t) => {
          return t.tipo === 'receita' ? acc + t.valor : acc - t.valor
        }, 0)

        const contaAlvo = contas.find((c) => c.id === contaDocId)
        if (contaAlvo) {
          await supabase
            .from('contas_bancarias')
            .update({ saldo_atual: Number(contaAlvo.saldo_atual || 0) + delta })
            .eq('id', contaAlvo.id)
        }
      }

      await carregarDados()
      setModalDocAberto(false)
      setArquivoDoc(null)
      setDadosDoc(null)
      alert(`Sucesso! ${transacoesParaInserir.length} lançamentos foram importados, conciliados e salvos no financeiro.`)
    } catch (err: any) {
      alert('Erro ao salvar lançamentos no banco: ' + err.message)
    } finally {
      setSalvandoDoc(false)
    }
  }

  return (
    <div>
      {/* Topo / Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.025em' }}>
              Finanças — {mesAtual.rotuloLongo}
            </h1>
            {mesAtual.ehMesAtual ? (
              <span className="badge badge-success" style={{ fontSize: '0.8rem', padding: '4px 10px' }}>
                📅 Mês Atual
              </span>
            ) : (
              <span className="badge badge-primary" style={{ fontSize: '0.8rem', padding: '4px 10px' }}>
                📆 Competência {mesAtual.rotuloCurto}
              </span>
            )}
          </div>
          <p style={{ color: 'var(--texto-secundario)', fontSize: '0.875rem', marginTop: '4px' }}>
            Visão integrada com Open Finance das entradas, contas pagas e vencimentos de {mesAtual.rotuloLongo}.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button onClick={() => setModalContaAberto(true)} className="btn btn-secondary">
            🏦 + Nova Conta
          </button>
          <button onClick={iniciarCriacaoRecorrente} className="btn btn-secondary">
            📋 + Empréstimo / Recorrência
          </button>
          <button onClick={() => setModalContrachequeAberto(true)} className="btn btn-secondary">
            📄 Importar Contracheque
          </button>
          <button onClick={() => setModalDocAberto(true)} className="btn btn-primary">
            💳 Importar Fatura / Extrato (IA)
          </button>
        </div>
      </div>

      {/* Card/Banner Superior: Open Finance — Pluggy & UseSecuro */}
      <div
        className="card"
        style={{
          marginBottom: '20px',
          background: 'linear-gradient(135deg, #ffffff 0%, #f0fdf4 55%, #eff6ff 100%)',
          borderColor: '#a7f3d0',
          padding: '22px 24px',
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                🏦 Open Finance — Pluggy &amp; UseSecuro
              </h2>

              {carregandoOpenFinance && !openFinanceStatus ? (
                <span className="badge badge-primary">⏳ Verificando conexão...</span>
              ) : openFinanceStatus?.configurado && openFinanceStatus?.online ? (
                <span className="badge badge-success">
                  ● Online • {qtdConexoesPluggy}{' '}
                  {qtdConexoesPluggy === 1 ? 'conexão Pluggy ativa' : 'conexões Pluggy ativas'}
                </span>
              ) : openFinanceStatus?.configurado ? (
                <span className="badge badge-warning">⚠️ Instância UseSecuro offline</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setModalConfigOfAberto(true)}
                  className="badge badge-warning"
                  style={{ cursor: 'pointer' }}
                >
                  ⚙️ Configurar
                </button>
              )}

              {conexoesPluggyLista.map((cx) => (
                <span
                  key={cx.id}
                  className="badge"
                  style={{
                    backgroundColor: '#ffffff',
                    border: '1px solid #cbd5e1',
                    color: '#334155',
                    fontSize: '0.72rem',
                  }}
                >
                  🔗 {cx.instituicao || cx.provider || 'Pluggy'}
                </span>
              ))}
            </div>

            <div style={{ fontSize: '0.8rem', color: '#475569' }}>
              Última sincronização: <strong>{ultimaSyncTexto}</strong>
              {mesAtual.prefixoMes ? ` • Competência ativa: ${mesAtual.rotuloLongo}` : ''}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => handleSincronizarOpenFinance(false)}
              disabled={Boolean(sincronizandoOpenFinance)}
              className="btn btn-emerald"
              style={{ padding: '9px 16px' }}
            >
              {sincronizandoOpenFinance === 'sync'
                ? '⏳ Sincronizando...'
                : '🔄 Sincronizar Pluggy / UseSecuro'}
            </button>

            <button
              type="button"
              onClick={() => handleSincronizarOpenFinance(true)}
              disabled={Boolean(sincronizandoOpenFinance)}
              className="btn btn-secondary"
              style={{ padding: '9px 14px', borderColor: '#93c5fd', color: '#1d4ed8', backgroundColor: '#ffffff' }}
              title="Aciona atualização remota dos bancos conectados no Pluggy antes de importar"
            >
              {sincronizandoOpenFinance === 'pluggy'
                ? '⚡ Atualizando Pluggy...'
                : '⚡ Atualizar Bancos (Pluggy)'}
            </button>

            <a
              href={urlPainelUseSecuro}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary"
              style={{ padding: '9px 14px', backgroundColor: '#ffffff' }}
              title="Abrir painel UseSecuro para conectar novos bancos via widget Pluggy"
            >
              ↗ Painel UseSecuro
            </a>

            <button
              type="button"
              onClick={() => setModalConfigOfAberto(true)}
              className="btn btn-secondary"
              style={{ padding: '9px 12px', backgroundColor: '#ffffff' }}
              title="Configurar URL, Workspace ID e Token PAT do UseSecuro"
            >
              ⚙️ Configurar Conexão
            </button>
          </div>
        </div>

        {/* Feedback da Sincronização / Configuração */}
        {feedbackOpenFinance && (
          <div
            style={{
              marginTop: '14px',
              padding: '11px 14px',
              borderRadius: 'var(--raio-md)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
              fontSize: '0.84rem',
              fontWeight: 500,
              backgroundColor:
                feedbackOpenFinance.tipo === 'sucesso'
                  ? '#ecfdf5'
                  : feedbackOpenFinance.tipo === 'erro'
                  ? '#fef2f2'
                  : '#eff6ff',
              color:
                feedbackOpenFinance.tipo === 'sucesso'
                  ? '#065f46'
                  : feedbackOpenFinance.tipo === 'erro'
                  ? '#991b1b'
                  : '#1e40af',
              border: `1px solid ${
                feedbackOpenFinance.tipo === 'sucesso'
                  ? '#6ee7b7'
                  : feedbackOpenFinance.tipo === 'erro'
                  ? '#fecaca'
                  : '#bfdbfe'
              }`,
            }}
          >
            <span>
              {feedbackOpenFinance.tipo === 'sucesso' ? '✅ ' : feedbackOpenFinance.tipo === 'erro' ? '⚠️ ' : 'ℹ️ '}
              {feedbackOpenFinance.texto}
            </span>
            <button
              type="button"
              onClick={() => setFeedbackOpenFinance(null)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                color: 'inherit',
                fontSize: '0.95rem',
              }}
              aria-label="Fechar aviso"
            >
              ✕
            </button>
          </div>
        )}

        {/* Cards internos: Saldo em Caixa Open Finance + Faturas Abertas dos Cartões */}
        {(openFinanceStatus?.online || contasCaixaOF.length > 0 || cartoesCreditoOF.length > 0) && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '14px',
              marginTop: '16px',
            }}
          >
            {/* Saldo em Caixa Open Finance */}
            <div
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.9)',
                border: '1px solid #d1fae5',
                borderRadius: 'var(--raio-md)',
                padding: '14px 16px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#047857', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                  💰 Saldo em Caixa Open Finance
                </span>
                <span style={{ fontSize: '0.73rem', color: '#64748b' }}>
                  {contasCaixaOF.length} {contasCaixaOF.length === 1 ? 'conta' : 'contas'}
                </span>
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                R$ {Number(saldoCaixaOF || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
              {contasCaixaOF.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                  {contasCaixaOF.map((cc) => (
                    <span
                      key={cc.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.74rem',
                        padding: '3px 9px',
                        borderRadius: '9999px',
                        backgroundColor: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        color: '#334155',
                        fontWeight: 600,
                      }}
                    >
                      {cc.conectado_pluggy ? '⚡' : '🏦'} {cc.nome}: R${' '}
                      {Number(cc.saldo || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Faturas Abertas dos Cartões */}
            <div
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.9)',
                border: '1px solid #bfdbfe',
                borderRadius: 'var(--raio-md)',
                padding: '14px 16px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.02em' }}>
                  💳 Faturas Abertas dos Cartões
                </span>
                <span style={{ fontSize: '0.73rem', color: '#64748b' }}>
                  {cartoesCreditoOF.length} {cartoesCreditoOF.length === 1 ? 'cartão' : 'cartões'}
                </span>
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', marginTop: '4px' }}>
                R$ {Number(totalFaturasCartoesOF || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
              </div>
              {cartoesCreditoOF.length > 0 ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '10px' }}>
                  {cartoesCreditoOF.map((cartao) => (
                    <span
                      key={cartao.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        fontSize: '0.74rem',
                        padding: '3px 9px',
                        borderRadius: '9999px',
                        backgroundColor: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        color: '#1e3a8a',
                        fontWeight: 600,
                      }}
                    >
                      💳 {cartao.nome}: R${' '}
                      {Math.abs(Number(cartao.saldo || 0)).toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '8px' }}>
                  Nenhuma fatura aberta retornada pelos cartões conectados.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Barra de Navegação / Seletor de Mês (America/Belem) */}
      <div
        className="card"
        style={{
          marginBottom: '20px',
          padding: '14px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <button
          type="button"
          onClick={() => handleTrocarMes(deslocarMesPrefixo(mesSelecionado, -1))}
          disabled={!mesSelecionado || carregando}
          className="btn btn-secondary"
          style={{ padding: '8px 14px', fontSize: '0.84rem' }}
        >
          ◀ Mês Anterior
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <span style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--texto-principal)' }}>
            {mesAtual.rotuloLongo}
          </span>
          {mesAtual.ehMesAtual ? (
            <span className="badge badge-success">Mês Atual</span>
          ) : (
            mesAtualReal && (
              <button
                type="button"
                onClick={() => handleTrocarMes(mesAtualReal)}
                className="btn btn-secondary"
                style={{
                  padding: '4px 12px',
                  fontSize: '0.76rem',
                  borderRadius: '9999px',
                  borderColor: '#a7f3d0',
                  backgroundColor: '#ecfdf5',
                  color: '#047857',
                }}
              >
                ↩ Voltar p/ Mês Atual
              </button>
            )
          )}
        </div>

        <button
          type="button"
          onClick={() => handleTrocarMes(deslocarMesPrefixo(mesSelecionado, 1))}
          disabled={!mesSelecionado || carregando}
          className="btn btn-secondary"
          style={{ padding: '8px 14px', fontSize: '0.84rem' }}
        >
          Próximo Mês ▶
        </button>
      </div>

      {/* Resumo Executivo do Mês Atual */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
          marginBottom: '32px',
        }}
      >
        <div className="card" style={{ borderLeft: '4px solid var(--cor-sucesso)' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)', fontWeight: 600 }}>
            ⬇️ Entradas em {mesAtual.nomeMes}
          </div>
          <div style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--cor-sucesso)', marginTop: '6px' }}>
            R$ {resumoMesAtual.receitas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="card" style={{ borderLeft: '4px solid #3b82f6' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)', fontWeight: 600 }}>
            ✅ Pagas em {mesAtual.nomeMes}
          </div>
          <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#1e293b', marginTop: '6px' }}>
            R$ {resumoMesAtual.despesasPagas.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="card" style={{ borderLeft: '4px solid var(--cor-alerta)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)', fontWeight: 600 }}>
              🧾 A Pagar em {mesAtual.nomeMes}
            </span>
            <span className="badge badge-warning">{resumoMesAtual.qtdPendentes} neste mês</span>
          </div>
          <div style={{ fontSize: '1.55rem', fontWeight: 800, color: '#b45309', marginTop: '6px' }}>
            R$ {resumoMesAtual.despesasPendentes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          {contasPendentesMesNomes.length > 0 && (
            <div style={{ fontSize: '0.72rem', color: 'var(--texto-secundario)', marginTop: '6px' }}>
              {contasPendentesMesNomes.slice(0, 2).join(' • ')}
            </div>
          )}
        </div>

        <div className="card" style={{ borderLeft: `4px solid ${saldoMesAtual >= 0 ? 'var(--cor-sucesso)' : 'var(--cor-perigo)'}` }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)', fontWeight: 600 }}>
            💰 Saldo do Mês ({mesAtual.rotuloCurto})
          </div>
          <div
            style={{
              fontSize: '1.55rem',
              fontWeight: 800,
              color: saldoMesAtual >= 0 ? 'var(--cor-sucesso)' : 'var(--cor-perigo)',
              marginTop: '6px',
            }}
          >
            R$ {saldoMesAtual.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Seção 1: Minhas Contas Bancárias & Carteiras */}
      <div style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600 }}>Minhas Contas & Carteiras</h2>
          <span style={{ fontSize: '0.875rem', color: 'var(--texto-secundario)' }}>
            Saldo Consolidado: <strong>R$ {contas.reduce((acc, c) => acc + Number(c.saldo_atual || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong>
          </span>
        </div>

        {contas.length === 0 && !carregando ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--texto-secundario)', padding: '24px' }}>
            Nenhuma conta bancária cadastrada. Clique em "+ Nova Conta" para começar.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '20px' }}>
            {contas.map((conta) => (
              <div key={conta.id} className="card" style={{ borderLeft: '4px solid var(--cor-primaria)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <div>
                    <span style={{ fontWeight: 600, fontSize: '1rem' }}>{conta.nome}</span>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>{conta.instituicao || 'Conta'}</div>
                  </div>
                  <span className="badge badge-primary">Ativa</span>
                </div>
                <div style={{ fontSize: '1.5rem', fontWeight: 700, marginTop: '8px', color: Number(conta.saldo_atual) >= 0 ? 'var(--cor-sucesso)' : 'var(--cor-perigo)' }}>
                  R$ {Number(conta.saldo_atual || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Seção 2: Empréstimos & Despesas Recorrentes (com Controle de Quitação e Parcelas) */}
      <div style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600 }}>Empréstimos & Despesas Recorrentes</h2>
          <button
            type="button"
            onClick={iniciarCriacaoRecorrente}
            className="btn btn-secondary"
            style={{ padding: '6px 14px', fontSize: '0.825rem' }}
          >
            📋 + Cadastrar Empréstimo
          </button>
        </div>

        {recorrentes.length === 0 && !carregando ? (
          <div className="card" style={{ padding: '32px', textAlign: 'center', color: 'var(--texto-secundario)' }}>
            Nenhum empréstimo ou despesa recorrente cadastrada. Clique em "+ Cadastrar Empréstimo" para controlar parcelas e amortização.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
            {recorrentes.map((rec) => {
              const isEmprestimo = rec.tipo === 'emprestimo' || rec.tipo === 'financiamento'
              const totalParc = rec.total_parcelas || 0
              const pagas = rec.parcelas_pagas || 0
              const porcentagem = totalParc > 0 ? Math.min(Math.round((pagas / totalParc) * 100), 100) : 0
              const contaVinculada = contas.find((c) => c.id === rec.conta_padrao_id)

              return (
                <div key={rec.id} className="card" style={{ borderLeft: isEmprestimo ? '4px solid var(--cor-alerta)' : '4px solid var(--cor-primaria)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <div>
                      <span style={{ fontWeight: 600, fontSize: '1rem' }}>{rec.nome}</span>
                      <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)', marginTop: '2px' }}>
                        {contaVinculada ? `Débito em: ${contaVinculada.nome}` : 'Sem débito automático'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <span className={`badge ${isEmprestimo ? 'badge-warning' : 'badge-primary'}`}>
                        {rec.tipo.toUpperCase()}
                      </span>
                      <button
                        type="button"
                        onClick={() => iniciarEdicaoRecorrente(rec)}
                        className="btn btn-secondary"
                        style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                        title="Editar"
                      >
                        ✏️
                      </button>
                      <button
                        type="button"
                        onClick={() => excluirRecorrente(rec.id, rec.nome)}
                        className="btn btn-secondary"
                        style={{ padding: '2px 6px', fontSize: '0.75rem', color: 'var(--cor-perigo)' }}
                        title="Excluir"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: '12px' }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Valor da Parcela</div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--cor-perigo)' }}>
                        R$ {Number(rec.valor_parcela).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Vencimento</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Todo dia {rec.dia_vencimento}</div>
                    </div>
                  </div>

                  {isEmprestimo && totalParc > 0 && (
                    <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--borda)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '6px' }}>
                        <span>
                          Parcelas: <strong>{pagas} de {totalParc} pagas</strong>
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--cor-primaria)' }}>{porcentagem}%</span>
                      </div>
                      <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--bg-hover)', borderRadius: 'var(--raio-full)', overflow: 'hidden' }}>
                        <div style={{ width: `${porcentagem}%`, height: '100%', backgroundColor: 'var(--cor-sucesso)', borderRadius: 'var(--raio-full)' }} />
                      </div>

                      {rec.saldo_devedor_total !== null && rec.saldo_devedor_total !== undefined && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--texto-secundario)', marginTop: '8px' }}>
                          <span>Saldo Devedor Restante:</span>
                          <strong>R$ {Number(rec.saldo_devedor_total).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ marginTop: '16px' }}>
                    <button
                      type="button"
                      onClick={() => quitarParcelaManual(rec)}
                      className="btn btn-secondary"
                      style={{ width: '100%', fontSize: '0.8rem', padding: '6px 12px' }}
                    >
                      ✓ Registrar Pagamento da Parcela {pagas + 1}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Seção 3: Cofrinhos / Metas da Família (com Criar, Editar, Excluir, Aportar e Resgatar) */}
      <div style={{ marginBottom: '32px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600 }}>Cofrinhos & Metas da Família</h2>
          <button
            type="button"
            onClick={iniciarCriacaoCofrinho}
            className="btn btn-secondary"
            style={{ padding: '6px 14px', fontSize: '0.825rem' }}
          >
            🐷 + Novo Cofrinho
          </button>
        </div>

        {cofrinhos.length === 0 && !carregando ? (
          <div className="card" style={{ padding: '32px', textAlign: 'center', color: 'var(--texto-secundario)' }}>
            Nenhum cofrinho cadastrado ainda. Clique em "🐷 + Novo Cofrinho" para criar metas como Férias, Reserva de Emergência, etc.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
            {cofrinhos.map((cofre) => {
              const porcentagem = Math.min(Math.round((cofre.saldo_atual / cofre.meta_valor) * 100), 100)
              return (
                <div key={cofre.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontWeight: 600, fontSize: '1rem' }}>{cofre.nome}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className="badge badge-primary">{porcentagem}%</span>
                      <button
                        type="button"
                        onClick={() => iniciarEdicaoCofrinho(cofre)}
                        className="btn btn-secondary"
                        style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                        title="Editar cofrinho"
                      >
                        ✏️
                      </button>
                      <button
                        type="button"
                        onClick={() => excluirCofrinho(cofre.id, cofre.nome)}
                        className="btn btn-secondary"
                        style={{ padding: '4px 8px', fontSize: '0.75rem', color: 'var(--cor-perigo)' }}
                        title="Excluir cofrinho"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>

                  <div style={{ fontSize: '1.4rem', fontWeight: 700 }}>
                    R$ {Number(cofre.saldo_atual || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}{' '}
                    <span style={{ fontSize: '0.85rem', color: 'var(--texto-secundario)', fontWeight: 400 }}>
                      de R$ {Number(cofre.meta_valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  {cofre.data_limite && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)', marginTop: '4px' }}>
                      Meta para: {cofre.data_limite}
                    </div>
                  )}

                  <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--bg-hover)', borderRadius: 'var(--raio-full)', marginTop: '12px', overflow: 'hidden' }}>
                    <div style={{ width: `${porcentagem}%`, height: '100%', backgroundColor: 'var(--cor-primaria)', borderRadius: 'var(--raio-full)' }} />
                  </div>

                  <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                    <button
                      type="button"
                      onClick={() => setCofrinhoOperacao({ cofre, tipo: 'deposito' })}
                      className="btn btn-primary"
                      style={{ flex: 1, padding: '6px 12px', fontSize: '0.8rem' }}
                    >
                      + Guardar Dinheiro
                    </button>
                    <button
                      type="button"
                      onClick={() => setCofrinhoOperacao({ cofre, tipo: 'resgate' })}
                      className="btn btn-secondary"
                      style={{ flex: 1, padding: '6px 12px', fontSize: '0.8rem' }}
                    >
                      - Resgatar
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Formulário Rápido de Lançamento Manual com Seleção de Conta */}
      <div className="card" style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '16px' }}>Novo Lançamento Financeiro Manual</h2>
        <form onSubmit={handleAdicionar} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Descrição</label>
            <input
              type="text"
              className="input"
              placeholder="Ex: Conta de Luz"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Valor (R$)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              placeholder="0,00"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Tipo</label>
            <select
              className="input"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as any)}
            >
              <option value="despesa_variavel">Despesa Variável</option>
              <option value="despesa_fixa">Despesa Fixa</option>
              <option value="assinatura">Assinatura</option>
              <option value="receita">Receita</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Conta Bancária</label>
            <select
              className="input"
              value={contaIdSelecionada}
              onChange={(e) => setContaIdSelecionada(e.target.value)}
            >
              <option value="">Sem vínculo</option>
              {contas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Vencimento</label>
            <input
              type="date"
              className="input"
              value={dataVencimento}
              onChange={(e) => setDataVencimento(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ height: '42px' }} disabled={salvando}>
            {salvando ? 'Salvando...' : '+ Lançar'}
          </button>
        </form>
      </div>

      {/* Lista de Transações com Filtros Rápidos, Busca e Paginação de 20 por página */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 600 }}>
              Lançamentos de {mesAtual.rotuloLongo}
            </h2>
            <p style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)', marginTop: '2px' }}>
              Mostrando {transacoesFiltradas.length > 0 ? indiceInicio + 1 : 0} a{' '}
              {Math.min(indiceInicio + ITENS_POR_PAGINA, transacoesFiltradas.length)} de{' '}
              {transacoesFiltradas.length} lançamentos
              {transacoesFiltradas.length !== transacoesMesAtual.length
                ? ` (filtrado de ${transacoesMesAtual.length} no mês)`
                : ' deste mês'}
              .
            </p>
          </div>

          {/* Controles de Paginação no topo da tabela */}
          {totalPaginas > 1 && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setPaginaAtual((p) => Math.max(1, Math.min(p, totalPaginas) - 1))}
                disabled={paginaSegura === 1}
                className="btn btn-secondary"
                style={{ padding: '4px 10px', fontSize: '0.8rem' }}
              >
                ◀ Anterior
              </button>
              <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                {paginaSegura} / {totalPaginas}
              </span>
              <button
                type="button"
                onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, Math.min(p, totalPaginas) + 1))}
                disabled={paginaSegura >= totalPaginas}
                className="btn btn-secondary"
                style={{ padding: '4px 10px', fontSize: '0.8rem' }}
              >
                Próxima ▶
              </button>
            </div>
          )}
        </div>

        {/* Barra de Pills de Filtro Rápido + Campo de Busca por Descrição */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '18px',
            paddingBottom: '14px',
            borderBottom: '1px solid var(--borda)',
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(
              [
                { id: 'todos', label: `Todos (${transacoesMesAtual.length})` },
                { id: 'entradas', label: `Entradas (${resumoMesAtual.qtdEntradas})` },
                { id: 'pagas', label: `Pagas (${resumoMesAtual.qtdPagas})` },
                { id: 'a_pagar', label: `A Pagar (${resumoMesAtual.qtdPendentes})` },
              ] as { id: FiltroRapidoTransacao; label: string }[]
            ).map((pill) => {
              const ativo = filtroRapido === pill.id
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setFiltroRapido(pill.id)
                    setPaginaAtual(1)
                  }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '9999px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: ativo ? '1px solid var(--cor-primaria)' : '1px solid var(--borda)',
                    backgroundColor: ativo ? 'var(--cor-primaria)' : '#ffffff',
                    color: ativo ? '#ffffff' : 'var(--texto-secundario)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {pill.label}
                </button>
              )
            })}
          </div>

          <div style={{ position: 'relative', minWidth: '250px', flex: '1 1 260px', maxWidth: '380px' }}>
            <input
              type="text"
              className="input"
              placeholder="🔍 Buscar lançamento por descrição..."
              value={buscaTransacao}
              onChange={(e) => {
                setBuscaTransacao(e.target.value)
                setPaginaAtual(1)
              }}
              style={{
                padding: '8px 34px 8px 14px',
                fontSize: '0.85rem',
                borderRadius: '9999px',
              }}
            />
            {buscaTransacao && (
              <button
                type="button"
                onClick={() => {
                  setBuscaTransacao('')
                  setPaginaAtual(1)
                }}
                title="Limpar busca"
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: 'var(--texto-secundario)',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                }}
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {transacoesFiltradas.length === 0 && !carregando ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--texto-secundario)' }}>
            {transacoesMesAtual.length === 0
              ? `Nenhum lançamento financeiro registrado para ${mesAtual.rotuloLongo} ainda.`
              : 'Nenhum lançamento corresponde ao filtro ou busca atual.'}
          </div>
        ) : (
          <>
            <div className="tabela-container">
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Descrição</th>
                    <th>Tipo</th>
                    <th>Conta Bancária</th>
                    <th>Vencimento</th>
                    <th>Valor</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {transacoesPaginadas.map((t) => {
                    const contaVinculada = contas.find((c) => c.id === t.conta_id)
                    const isRecorrente = Boolean(t.recorrencia_id)
                    const origemObs = obterOrigemObservacao(t.observacoes)
                    const obsLimpa = limparObservacaoFinanceira(t.observacoes)
                    const descricaoLimpa = limparObservacaoFinanceira(t.descricao) || t.descricao
                    const obsRedundante =
                      !obsLimpa ||
                      /^(sincronizado|importado)\s+(via\s+)?(pluggy|usesecuro|open\s*finance|gmail)[./!\s-]*$/i.test(
                        obsLimpa
                      )

                    return (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 500 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            {isRecorrente && (
                              <span className="badge badge-warning" style={{ fontSize: '0.7rem', padding: '2px 8px' }}>
                                Recorrente
                              </span>
                            )}
                            <span>{descricaoLimpa}</span>

                            {origemObs.pluggySecuro && (
                              <span
                                className="badge"
                                style={{
                                  backgroundColor: '#ecfdf5',
                                  color: '#047857',
                                  border: '1px solid #a7f3d0',
                                  fontSize: '0.7rem',
                                  padding: '2px 8px',
                                }}
                                title="Sincronizado via Open Finance (Pluggy / UseSecuro)"
                              >
                                🏦 Pluggy / UseSecuro
                              </span>
                            )}

                            {origemObs.gmail && (
                              <span
                                className="badge"
                                style={{
                                  backgroundColor: '#eff6ff',
                                  color: '#1d4ed8',
                                  border: '1px solid #bfdbfe',
                                  fontSize: '0.7rem',
                                  padding: '2px 8px',
                                }}
                                title="Identificado via integração Gmail"
                              >
                                📧 Gmail
                              </span>
                            )}

                            {t.comprovante_url && (
                              <a
                                href={t.comprovante_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn btn-secondary"
                                style={{
                                  padding: '2px 8px',
                                  fontSize: '0.7rem',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                  textDecoration: 'none',
                                }}
                                title="Visualizar documento ou comprovante original"
                              >
                                📄 Anexo
                              </a>
                            )}
                          </div>

                          {!obsRedundante && (
                            <div
                              style={{
                                fontSize: '0.74rem',
                                color: 'var(--texto-secundario)',
                                fontWeight: 400,
                                marginTop: '4px',
                                lineHeight: 1.35,
                              }}
                            >
                              {obsLimpa}
                            </div>
                          )}
                        </td>
                        <td>
                          <span style={{ textTransform: 'capitalize' }}>
                            {t.tipo.replace('_', ' ')}
                          </span>
                        </td>
                        <td>
                          {contaVinculada ? (
                            <span className="badge badge-primary">
                              🏦 {contaVinculada.nome}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--texto-secundario)', fontSize: '0.8rem' }}>-</span>
                          )}
                        </td>
                        <td>{formatarDataIsoBr(t.data_vencimento)}</td>
                        <td style={{ fontWeight: 600, color: t.tipo === 'receita' ? 'var(--cor-sucesso)' : 'inherit' }}>
                          {t.tipo === 'receita' ? '+' : '-'} R$ {Number(t.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              t.status === 'pago'
                                ? 'badge-success'
                                : t.status === 'pendente'
                                ? 'badge-warning'
                                : 'badge-danger'
                            }`}
                          >
                            {t.status.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              onClick={() => iniciarEdicao(t)}
                              className="btn btn-secondary"
                              style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                              title="Editar lançamento"
                            >
                              ✏️ Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => excluirTransacao(t.id, t.descricao)}
                              disabled={excluindoTransacaoId === t.id}
                              className="btn btn-danger"
                              style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                              title="Excluir lançamento"
                            >
                              {excluindoTransacaoId === t.id ? 'Excluindo...' : '🗑️ Excluir'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Controles de Paginação no rodapé */}
            {totalPaginas > 1 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--borda)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)' }}>
                  Página {paginaSegura} de {totalPaginas}
                </span>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setPaginaAtual((p) => Math.max(1, Math.min(p, totalPaginas) - 1))}
                    disabled={paginaSegura === 1}
                    className="btn btn-secondary"
                    style={{ padding: '4px 12px', fontSize: '0.8rem' }}
                  >
                    ◀ Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, Math.min(p, totalPaginas) + 1))}
                    disabled={paginaSegura >= totalPaginas}
                    className="btn btn-secondary"
                    style={{ padding: '4px 12px', fontSize: '0.8rem' }}
                  >
                    Próxima ▶
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal de Criação / Edição de Empréstimo ou Recorrência */}
      {modalRecorrenteAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '540px', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                {recorrenteEditando ? '✏️ Editar Empréstimo / Recorrência' : '📋 Novo Empréstimo / Recorrência'}
              </h2>
              <button
                type="button"
                onClick={() => setModalRecorrenteAberto(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--texto-secundario)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSalvarRecorrente} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Identificação do Empréstimo / Despesa</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: Empréstimo Pessoal Nubank, Financiamento Imobiliário"
                  value={nomeRec}
                  onChange={(e) => setNomeRec(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Tipo de Recorrência</label>
                  <select
                    className="input"
                    value={tipoRec}
                    onChange={(e) => setTipoRec(e.target.value as any)}
                  >
                    <option value="emprestimo">Empréstimo</option>
                    <option value="financiamento">Financiamento</option>
                    <option value="despesa_fixa">Despesa Fixa (ex: Aluguel)</option>
                    <option value="assinatura">Assinatura</option>
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Valor da Parcela (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    placeholder="650.00"
                    value={valorParcelaRec}
                    onChange={(e) => setValorParcelaRec(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Dia do Vencimento</label>
                  <input
                    type="number"
                    min="1"
                    max="31"
                    className="input"
                    value={diaVencimentoRec}
                    onChange={(e) => setDiaVencimentoRec(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Total de Parcelas</label>
                  <input
                    type="number"
                    min="1"
                    className="input"
                    placeholder="Ex: 36"
                    value={totalParcelasRec}
                    onChange={(e) => setTotalParcelasRec(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Parcelas Pagas</label>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    value={parcelasPagasRec}
                    onChange={(e) => setParcelasPagasRec(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Saldo Devedor Total (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    placeholder="Ex: 15400.00"
                    value={saldoDevedorRec}
                    onChange={(e) => setSaldoDevedorRec(e.target.value)}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Conta de Débito Padrão</label>
                  <select
                    className="input"
                    value={contaPadraoRecId}
                    onChange={(e) => setContaPadraoRecId(e.target.value)}
                  >
                    <option value="">Nenhuma conta padrão</option>
                    {contas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Palavras-chave no Extrato (para Conciliação Automática)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: EMP NUBANK, DEB EMPRESTIMO, PARC EMP"
                  value={palavrasChaveRec}
                  onChange={(e) => setPalavrasChaveRec(e.target.value)}
                />
                <span style={{ fontSize: '0.725rem', color: 'var(--texto-secundario)', marginTop: '4px', display: 'block' }}>
                  A IA usará esses termos para identificar e abater as parcelas ao importar extratos bancários.
                </span>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" onClick={() => setModalRecorrenteAberto(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={salvandoRecorrente}>
                  {salvandoRecorrente ? 'Salvando...' : recorrenteEditando ? 'Salvar Alterações' : 'Cadastrar Compromisso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Criação / Edição de Cofrinho */}
      {modalCofrinhoCriarAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '480px', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                {cofrinhoEditando ? '✏️ Editar Cofrinho' : '🐷 Novo Cofrinho / Meta'}
              </h2>
              <button
                type="button"
                onClick={() => setModalCofrinhoCriarAberto(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--texto-secundario)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSalvarCofrinho} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Nome do Cofrinho</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: 🏖️ Férias de Verão, 🚗 Carro Novo, 🛡️ Reserva"
                  value={nomeCofrinho}
                  onChange={(e) => setNomeCofrinho(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Meta de Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    className="input"
                    placeholder="10000.00"
                    value={metaCofrinho}
                    onChange={(e) => setMetaCofrinho(e.target.value)}
                    required
                  />
                </div>

                {!cofrinhoEditando && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Saldo Inicial (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      className="input"
                      placeholder="0.00"
                      value={saldoInicialCofrinho}
                      onChange={(e) => setSaldoInicialCofrinho(e.target.value)}
                    />
                  </div>
                )}

                {cofrinhoEditando && (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Ícone / Emoji</label>
                    <input
                      type="text"
                      className="input"
                      value={iconeCofrinho}
                      onChange={(e) => setIconeCofrinho(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Data Limite / Prazo (Opcional)</label>
                <input
                  type="date"
                  className="input"
                  value={dataLimiteCofrinho}
                  onChange={(e) => setDataLimiteCofrinho(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" onClick={() => setModalCofrinhoCriarAberto(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={salvandoCofrinho}>
                  {salvandoCofrinho ? 'Salvando...' : cofrinhoEditando ? 'Salvar Alterações' : 'Criar Cofrinho'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Operação em Cofrinho (Aporte / Resgate) */}
      {cofrinhoOperacao && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '460px', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                {cofrinhoOperacao.tipo === 'deposito' ? '💰 Guardar no Cofrinho' : '💸 Resgatar do Cofrinho'}
              </h2>
              <button
                type="button"
                onClick={() => setCofrinhoOperacao(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--texto-secundario)' }}
              >
                ✕
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: 'var(--texto-secundario)', marginBottom: '16px' }}>
              Cofrinho: <strong>{cofrinhoOperacao.cofre.nome}</strong> (Saldo: R$ {Number(cofrinhoOperacao.cofre.saldo_atual || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })})
            </p>

            <form onSubmit={handleAporteCofrinho} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Valor (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="input"
                  placeholder="0,00"
                  value={valorAporte}
                  onChange={(e) => setValorAporte(e.target.value)}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">
                  {cofrinhoOperacao.tipo === 'deposito' ? 'De qual conta sai o dinheiro?' : 'Para qual conta transferir o resgate?'}
                </label>
                <select
                  className="input"
                  value={contaAporteId}
                  onChange={(e) => setContaAporteId(e.target.value)}
                  required
                >
                  <option value="">Selecione uma conta</option>
                  {contas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome} (Saldo: R$ {Number(c.saldo_atual || 0).toFixed(2)})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" onClick={() => setCofrinhoOperacao(null)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={salvandoAporte}>
                  {salvandoAporte ? 'Processando...' : cofrinhoOperacao.tipo === 'deposito' ? 'Confirmar Aporte' : 'Confirmar Resgate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Importação de Fatura de Cartão / Extrato Bancário (IA) */}
      {modalDocAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '820px', maxHeight: '90vh', overflowY: 'auto', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>💳 Importar Extrato Bancário ou Fatura</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)', marginTop: '2px' }}>
                  Conciliação automática de débitos de empréstimos e compras individuais via Gemini 4 Argon.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalDocAberto(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--texto-secundario)' }}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label className="form-label">Selecione o arquivo da fatura ou extrato (PDF, PNG ou JPEG):</label>
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/jpg"
                className="input"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setArquivoDoc(e.target.files[0])
                    setDadosDoc(null)
                  }
                }}
              />
            </div>

            {arquivoDoc && !dadosDoc && (
              <button
                type="button"
                onClick={analisarDocumentoIA}
                className="btn btn-primary"
                style={{ width: '100%', marginBottom: '16px' }}
                disabled={analisandoDoc}
              >
                {analisandoDoc ? 'Extraindo lançamentos e conciliando empréstimos com Gemini 4 Argon... 🧠' : '✨ Extrair e Conciliar com IA'}
              </button>
            )}

            {dadosDoc && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                  <div style={{ padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Tipo Detectado</div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', textTransform: 'capitalize' }}>
                      {dadosDoc.tipo_documento === 'fatura_cartao' ? '💳 Fatura de Cartão' : '🏦 Extrato Bancário'}
                    </div>
                  </div>

                  <div style={{ padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Instituição / Banco</div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{dadosDoc.instituicao || 'Identificada'}</div>
                  </div>

                  <div style={{ padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>
                      {dadosDoc.tipo_documento === 'fatura_cartao' ? 'Vencimento da Fatura' : 'Período'}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      {dadosDoc.data_vencimento_fatura || dadosDoc.periodo_referencia || 'N/A'}
                    </div>
                  </div>

                  <div style={{ padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Valor Total</div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--cor-primaria)' }}>
                      R$ {Number(dadosDoc.valor_total || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Vincular estas movimentações a qual Conta Bancária / Cartão?</label>
                  <select
                    className="input"
                    value={contaDocId}
                    onChange={(e) => setContaDocId(e.target.value)}
                  >
                    <option value="">Selecione uma conta (opcional)</option>
                    {contas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} (Saldo: R$ {Number(c.saldo_atual || 0).toFixed(2)})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Lista de Transações com Seleção Individual e Destaque de Conciliação */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                      Transações Extraídas ({transacoesSelecionadas.length} de {dadosDoc.transacoes.length} selecionadas):
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (transacoesSelecionadas.length === dadosDoc.transacoes.length) {
                          setTransacoesSelecionadas([])
                        } else {
                          setTransacoesSelecionadas(dadosDoc.transacoes.map((_, i) => i))
                        }
                      }}
                      style={{ background: 'none', border: 'none', color: 'var(--cor-primaria)', fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      {transacoesSelecionadas.length === dadosDoc.transacoes.length ? 'Desmarcar todas' : 'Marcar todas'}
                    </button>
                  </div>

                  <div style={{ maxHeight: '250px', overflowY: 'auto', border: '1px solid var(--borda)', borderRadius: 'var(--raio-md)' }}>
                    <table className="tabela" style={{ fontSize: '0.8rem' }}>
                      <thead>
                        <tr>
                          <th style={{ width: '40px' }}>✓</th>
                          <th>Data</th>
                          <th>Lançamento / Estabelecimento</th>
                          <th>Tipo</th>
                          <th style={{ textAlign: 'right' }}>Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dadosDoc.transacoes.map((t, idx) => {
                          const selecionado = transacoesSelecionadas.includes(idx)
                          const conciliado = Boolean(t.recorrencia_id)

                          return (
                            <tr
                              key={idx}
                              onClick={() => toggleTransacaoSelecionada(idx)}
                              style={{
                                cursor: 'pointer',
                                backgroundColor: conciliado
                                  ? 'var(--cor-alerta-suave)'
                                  : selecionado
                                  ? 'var(--cor-primaria-suave)'
                                  : 'inherit',
                              }}
                            >
                              <td>
                                <input
                                  type="checkbox"
                                  checked={selecionado}
                                  onChange={() => {}}
                                  style={{ cursor: 'pointer' }}
                                />
                              </td>
                              <td>{t.data || '-'}</td>
                              <td style={{ fontWeight: 500 }}>
                                {conciliado && <span className="badge badge-warning" style={{ marginRight: '6px' }}>Conciliado</span>}
                                {t.descricao}
                              </td>
                              <td>
                                <span className={`badge ${t.tipo === 'receita' ? 'badge-success' : 'badge-danger'}`}>
                                  {t.tipo}
                                </span>
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: 600 }}>
                                R$ {Number(t.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={salvarDocumentoFinal}
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: '8px' }}
                  disabled={salvandoDoc || transacoesSelecionadas.length === 0}
                >
                  {salvandoDoc
                    ? 'Salvando no banco e arquivando no Storage...'
                    : `💾 Confirmar e Inserir ${transacoesSelecionadas.length} Transações no Financeiro`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Nova Conta Bancária */}
      {modalContaAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '460px', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>🏦 Nova Conta / Carteira</h2>
              <button
                type="button"
                onClick={() => setModalContaAberto(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.2rem', cursor: 'pointer', color: 'var(--texto-secundario)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCriarConta} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Nome da Conta / Identificação</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: Nubank Principal, Itaú, Carteira Dinheiro"
                  value={novaContaNome}
                  onChange={(e) => setNovaContaNome(e.target.value)}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Instituição Financeira</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: Nubank, Itaú, Inter, Espécie"
                  value={novaContaInstituicao}
                  onChange={(e) => setNovaContaInstituicao(e.target.value)}
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Saldo Inicial (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={novaContaSaldo}
                  onChange={(e) => setNovaContaSaldo(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" onClick={() => setModalContaAberto(false)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={salvandoConta}>
                  {salvandoConta ? 'Salvando...' : 'Criar Conta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Edição de Transação */}
      {transacaoEditando && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '540px', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>✏️ Editar Lançamento Financeiro</h2>
              <button
                type="button"
                onClick={() => setTransacaoEditando(null)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--texto-secundario)' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={salvarEdicaoFinal} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Descrição</label>
                <input
                  type="text"
                  className="input"
                  value={editDescricao}
                  onChange={(e) => setEditDescricao(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={editValor}
                    onChange={(e) => setEditValor(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Tipo</label>
                  <select
                    className="input"
                    value={editTipo}
                    onChange={(e) => setEditTipo(e.target.value as any)}
                  >
                    <option value="despesa_variavel">Despesa Variável</option>
                    <option value="despesa_fixa">Despesa Fixa</option>
                    <option value="assinatura">Assinatura</option>
                    <option value="receita">Receita</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Data de Vencimento</label>
                  <input
                    type="date"
                    className="input"
                    value={editDataVencimento}
                    onChange={(e) => setEditDataVencimento(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Status do Pagamento</label>
                  <select
                    className="input"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                  >
                    <option value="pago">Pago</option>
                    <option value="pendente">Pendente</option>
                    <option value="atrasado">Atrasado</option>
                  </select>
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Vincular à Conta Bancária</label>
                <select
                  className="input"
                  value={editContaId}
                  onChange={(e) => setEditContaId(e.target.value)}
                >
                  <option value="">Nenhuma conta vinculada</option>
                  {contas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button type="button" onClick={() => setTransacaoEditando(null)} className="btn btn-secondary">
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={salvandoEdicao}>
                  {salvandoEdicao ? 'Salvando...' : 'Salvar Alterações'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Importação de Contracheque */}
      {modalContrachequeAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '620px', maxHeight: '90vh', overflowY: 'auto', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>📄 Importar Contracheque com IA</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)', marginTop: '2px' }}>
                  Extração automática de proventos e descontos via Gemini e arquivamento no Storage.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalContrachequeAberto(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: 'var(--texto-secundario)' }}
              >
                ✕
              </button>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label className="form-label">Selecione o arquivo do contracheque (PDF, PNG ou JPEG):</label>
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/jpg"
                className="input"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    setArquivoContracheque(e.target.files[0])
                    setDadosContracheque(null)
                  }
                }}
              />
            </div>

            {arquivoContracheque && !dadosContracheque && (
              <button
                type="button"
                onClick={analisarContrachequeIA}
                className="btn btn-primary"
                style={{ width: '100%', marginBottom: '16px' }}
                disabled={analisandoIA}
              >
                {analisandoIA ? 'Analisando documento com Gemini 2.5 Flash... 🧠' : '✨ Processar Documento com IA'}
              </button>
            )}

            {dadosContracheque && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                  <div style={{ padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Fonte Pagadora</div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{dadosContracheque.fonte_pagadora || 'Identificada'}</div>
                  </div>

                  <div style={{ padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Competência</div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{dadosContracheque.mes_ano_referencia || 'N/A'}</div>
                  </div>

                  <div style={{ padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Total Bruto</div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      R$ {Number(dadosContracheque.total_vencimentos).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>

                  <div style={{ padding: '12px', borderRadius: 'var(--raio-md)', backgroundColor: 'var(--bg-hover)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>Descontos</div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--cor-perigo)' }}>
                      - R$ {Number(dadosContracheque.total_descontos).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: '16px',
                    borderRadius: 'var(--raio-md)',
                    backgroundColor: 'var(--cor-sucesso-suave)',
                    border: '1px solid var(--cor-sucesso)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--cor-sucesso)' }}>
                      SALÁRIO LÍQUIDO A REGISTRAR
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--texto-secundario)' }}>
                      Será creditado na conta selecionada
                    </div>
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--cor-sucesso)' }}>
                    R$ {Number(dadosContracheque.valor_liquido).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Creditar o valor em qual conta bancária?</label>
                  <select
                    className="input"
                    value={contaContrachequeId}
                    onChange={(e) => setContaContrachequeId(e.target.value)}
                  >
                    <option value="">Nenhuma conta específica</option>
                    {contas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} (Saldo atual: R$ {Number(c.saldo_atual || 0).toFixed(2)})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={salvarContrachequeFinal}
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  disabled={salvandoContracheque}
                >
                  {salvandoContracheque ? 'Enviando ao Storage e salvando...' : '💾 Confirmar e Creditar na Conta'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Configuração de Conexão Open Finance (UseSecuro / Pluggy) */}
      {modalConfigOfAberto && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
            padding: '16px',
          }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '520px', backgroundColor: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>
                  ⚙️ Configurar Conexão Open Finance
                </h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--texto-secundario)', marginTop: '2px' }}>
                  Conecte a instância UseSecuro integrada ao Pluggy para sincronizar contas e faturas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalConfigOfAberto(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '1.25rem',
                  cursor: 'pointer',
                  color: 'var(--texto-secundario)',
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSalvarConfigOpenFinance} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">URL do Painel UseSecuro (`base_url`)</label>
                <input
                  type="url"
                  className="input"
                  placeholder="https://bank.raevan.com.br"
                  value={ofBaseUrl}
                  onChange={(e) => setOfBaseUrl(e.target.value)}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Workspace ID (`workspace_id`)</label>
                <input
                  type="text"
                  className="input"
                  placeholder="Ex: 550e8400-e29b-41d4-a716-446655440000"
                  value={ofWorkspaceId}
                  onChange={(e) => setOfWorkspaceId(e.target.value)}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Personal Access Token (`pat_token`)</label>
                <input
                  type="password"
                  className="input"
                  placeholder="Informe o PAT Token gerado no UseSecuro"
                  value={ofPatToken}
                  onChange={(e) => setOfPatToken(e.target.value)}
                  required
                />
                <span style={{ fontSize: '0.73rem', color: 'var(--texto-secundario)', marginTop: '4px' }}>
                  Para adicionar novos bancos no widget Pluggy, acesse também o{' '}
                  <a
                    href={urlPainelUseSecuro}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--cor-primaria)', fontWeight: 600, textDecoration: 'underline' }}
                  >
                    Painel UseSecuro ↗
                  </a>
                  .
                </span>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setModalConfigOfAberto(false)}
                  className="btn btn-secondary"
                >
                  Cancelar
                </button>
                <button type="submit" className="btn btn-emerald" disabled={salvandoConfigOf}>
                  {salvandoConfigOf ? 'Salvando...' : '💾 Salvar Conexão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
