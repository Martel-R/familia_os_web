'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { useFamilia } from '@/lib/tenant/FamiliaContext'

function ehAvisoInformativoLimite(descricao?: string | null): boolean {
  return /(atualizar alguns limites|aumento de limite|novo limite dispon[ií]vel)/i.test(
    descricao || ''
  )
}

function obterIntervaloMesAtualBelem() {
  const hojeStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Belem',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  const [anoStr, mesStr] = hojeStr.split('-')
  const ano = Number(anoStr)
  const mes = Number(mesStr)
  const ultimoDia = new Date(ano, mes, 0).getDate()
  const inicioMes = `${anoStr}-${mesStr}-01`
  const fimMes = `${anoStr}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`
  const nomes = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ]
  const nomeMes = nomes[mes - 1] || mesStr
  return { hojeStr, inicioMes, fimMes, nomeMes, rotuloMesAno: `${nomeMes}/${anoStr}` }
}

export default function DashboardPage() {
  const { familia, usuarioAtual } = useFamilia()
  const [mesAtualInfo, setMesAtualInfo] = useState({
    hojeStr: '',
    inicioMes: '',
    fimMes: '',
    nomeMes: 'Mês Atual',
    rotuloMesAno: 'Mês Atual',
  })
  const [balancoLivre, setBalancoLivre] = useState(0)
  const [contasPendentes, setContasPendentes] = useState(0)
  const [pendentesCount, setPendentesCount] = useState(0)
  const [moedasTotal, setMoedasTotal] = useState(0)
  const [tarefas, setTarefas] = useState<any[]>([])
  const [eventos, setEventos] = useState<any[]>([])
  const [carregando, setCarregando] = useState(true)

  useEffect(() => {
    async function carregarDashboard() {
      try {
        setCarregando(true)
        const ctxMes = obterIntervaloMesAtualBelem()
        setMesAtualInfo(ctxMes)
        const { hojeStr: hojeBelemStr, inicioMes, fimMes } = ctxMes

        // 1. Transações estritamente do MÊS ATUAL para cálculo do balanço mensal
        const { data: transacoes } = await supabase
          .from('transacoes_financeiras')
          .select('descricao, tipo, valor, status, data_vencimento')
          .gte('data_vencimento', inicioMes)
          .lte('data_vencimento', fimMes)

        if (transacoes) {
          let receitas = 0
          let despesas = 0
          let pendentes = 0
          let countPendentes = 0

          transacoes.forEach((t) => {
            if (ehAvisoInformativoLimite(t.descricao)) return
            const v = Number(t.valor) || 0
            if (t.tipo === 'receita') {
              receitas += v
            } else {
              despesas += v
              if (t.status !== 'pago') {
                pendentes += v
                countPendentes++
              }
            }
          })

          setBalancoLivre(receitas - despesas)
          setContasPendentes(pendentes)
          setPendentesCount(countPendentes)
        }

        // 2. Tarefas e Moedas (com auto-reset por período no fuso America/Belem)

        const { data: rotinas } = await supabase
          .from('tarefas_rotinas')
          .select('*')
          .order('atualizado_em', { ascending: false })
          .limit(6)

        if (rotinas) {
          const rotinasAjustadas = await Promise.all(
            rotinas.map(async (r: any) => {
              const dataUltima = (r.ultima_conclusao_data || r.atualizado_em || '').slice(0, 10)
              const precisaReset =
                r.esta_concluida &&
                r.recorrencia !== 'unica' &&
                (!dataUltima || dataUltima < hojeBelemStr)
              if (precisaReset) {
                const payloadReset: any = { esta_concluida: false }
                if (r.aberta_para_todos) payloadReset.responsavel_id = null
                await supabase.from('tarefas_rotinas').update(payloadReset).eq('id', r.id)
                return { ...r, ...payloadReset }
              }
              return r
            })
          )
          setTarefas(rotinasAjustadas.slice(0, 4))
          const moedas = rotinasAjustadas
            .filter((r) => r.esta_concluida)
            .reduce((acc, r) => acc + (r.moedas_recompensa || 0), 0)
          setMoedasTotal(moedas)
        }

        // 3. Eventos
        const { data: evs } = await supabase
          .from('eventos')
          .select('*')
          .order('data_evento', { ascending: true })
          .limit(3)

        if (evs) {
          setEventos(evs)
        }
      } catch (err) {
        console.error('Erro ao carregar dashboard:', err)
      } finally {
        setCarregando(false)
      }
    }

    carregarDashboard()
  }, [])

  const primeiroNome = usuarioAtual?.nome ? usuarioAtual.nome.split(' ')[0] : null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Banner de Boas-Vindas Acolhedor */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #ffffff 0%, #f0fdf4 65%, #eff6ff 100%)',
          borderColor: '#d1fae5',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '18px',
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 12px',
              borderRadius: '9999px',
              fontSize: '0.75rem',
              fontWeight: 700,
              backgroundColor: '#ecfdf5',
              color: '#047857',
              border: '1px solid #a7f3d0',
              marginBottom: '10px',
            }}
          >
            🏡 {familia.nome || 'Nossa Casa'}
          </span>
          <h1
            style={{
              fontSize: '1.75rem',
              fontWeight: 800,
              color: '#0f172a',
              letterSpacing: '-0.025em',
            }}
          >
            {primeiroNome ? `Olá, ${primeiroNome}! Que bom ter você aqui.` : 'Resumo do Dia da Família'}
          </h1>
          <p style={{ color: '#475569', fontSize: '0.92rem', marginTop: '6px' }}>
            Veja como estão as contas, as tarefas do dia e os próximos compromissos da casa.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <Link
            href="/muse"
            className="btn btn-emerald"
            style={{ borderRadius: '9999px', padding: '10px 18px' }}
          >
            ✨ Falar com a Ev
          </Link>
          <Link
            href="/automacao"
            className="btn btn-secondary"
            style={{ borderRadius: '9999px', padding: '10px 16px' }}
          >
            💡 Luzes da Casa
          </Link>
          <Link
            href="/financas"
            className="btn btn-secondary"
            style={{ borderRadius: '9999px', padding: '10px 16px' }}
          >
            🏦 Finanças &amp; Open Finance
          </Link>
          <Link
            href="/rotinas"
            className="btn btn-primary"
            style={{ borderRadius: '9999px', padding: '10px 16px' }}
          >
            + Nova Rotina
          </Link>
        </div>
      </div>

      {/* Grid de Cards Resumo */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '20px',
        }}
      >
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  backgroundColor: '#ecfdf5',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.15rem',
                }}
              >
                💰
              </span>
              <span style={{ fontSize: '0.9rem', color: '#475569', fontWeight: 600 }}>
                Saldo do Mês ({mesAtualInfo.nomeMes})
              </span>
            </div>
            <span className="badge badge-success">{carregando ? '...' : mesAtualInfo.rotuloMesAno}</span>
          </div>
          <div
            style={{
              fontSize: '1.8rem',
              fontWeight: 800,
              color: balancoLivre >= 0 ? '#059669' : '#dc2626',
            }}
          >
            R$ {balancoLivre.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', gap: '8px' }}>
            <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Entradas menos despesas de {mesAtualInfo.nomeMes.toLowerCase()}
            </p>
            <Link
              href="/financas"
              style={{ fontSize: '0.78rem', fontWeight: 600, color: '#047857', whiteSpace: 'nowrap' }}
            >
              Open Finance →
            </Link>
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  backgroundColor: '#fffbeb',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.15rem',
                }}
              >
                🧾
              </span>
              <span style={{ fontSize: '0.9rem', color: '#475569', fontWeight: 600 }}>
                Contas deste Mês
              </span>
            </div>
            <span className="badge badge-warning">{pendentesCount} em aberto</span>
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0f172a' }}>
            R$ {contasPendentes.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px', gap: '8px' }}>
            <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Aguardando pagamento em {mesAtualInfo.rotuloMesAno}
            </p>
            <Link
              href="/financas"
              style={{ fontSize: '0.78rem', fontWeight: 600, color: '#b45309', whiteSpace: 'nowrap' }}
            >
              Ver contas →
            </Link>
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '12px',
                  backgroundColor: '#eef2ff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.15rem',
                }}
              >
                ⭐
              </span>
              <span style={{ fontSize: '0.9rem', color: '#475569', fontWeight: 600 }}>
                Moedas das Rotinas
              </span>
            </div>
            <span className="badge badge-primary">Conquistas</span>
          </div>
          <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0f172a' }}>
            {moedasTotal}{' '}
            <span style={{ fontSize: '1rem', fontWeight: 500, color: '#64748b' }}>moedas</span>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '8px' }}>
            Acumuladas nas tarefas concluídas hoje
          </p>
        </div>
      </div>

      {/* Seção com Duas Colunas: Tarefas & Eventos */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        {/* Tarefas e Rotinas do Dia */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a' }}>
              ⭐ Rotinas do Dia
            </h2>
            <Link
              href="/rotinas"
              style={{
                fontSize: '0.84rem',
                color: '#047857',
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: '9999px',
                backgroundColor: '#ecfdf5',
              }}
            >
              Ver todas →
            </Link>
          </div>

          {tarefas.length === 0 ? (
            <div
              style={{
                color: '#475569',
                fontSize: '0.88rem',
                padding: '28px 16px',
                textAlign: 'center',
                backgroundColor: '#f8fafc',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
              }}
            >
              {carregando ? 'Carregando rotinas...' : 'Nenhuma rotina cadastrada ainda. Que tal criar a primeira?'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {tarefas.map((t) => (
                <div
                  key={t.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '13px 15px',
                    borderRadius: '16px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#0f172a' }}>
                      {t.titulo}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', textTransform: 'capitalize', marginTop: '2px' }}>
                      {t.recorrencia} • +{t.moedas_recompensa} moedas
                    </div>
                  </div>
                  <span className={`badge ${t.esta_concluida ? 'badge-success' : 'badge-warning'}`}>
                    {t.esta_concluida ? 'Feita' : 'Para hoje'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Próximos Eventos & Compromissos */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <h2 style={{ fontSize: '1.125rem', fontWeight: 700, color: '#0f172a' }}>
              📅 Próximos Compromissos
            </h2>
            <Link
              href="/eventos"
              style={{
                fontSize: '0.84rem',
                color: '#1d4ed8',
                fontWeight: 600,
                padding: '4px 10px',
                borderRadius: '9999px',
                backgroundColor: '#eff6ff',
              }}
            >
              Ver agenda →
            </Link>
          </div>

          {eventos.length === 0 ? (
            <div
              style={{
                color: '#475569',
                fontSize: '0.88rem',
                padding: '28px 16px',
                textAlign: 'center',
                backgroundColor: '#f8fafc',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
              }}
            >
              {carregando ? 'Carregando agenda...' : 'Nenhum evento agendado para os próximos dias.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {eventos.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '13px 15px',
                    borderRadius: '16px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#0f172a' }}>
                      {ev.nome}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
                      {ev.descricao || 'Local a combinar'}
                    </div>
                  </div>
                  <span className="badge badge-primary">
                    R$ {Number(ev.orcamento_estimado || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
