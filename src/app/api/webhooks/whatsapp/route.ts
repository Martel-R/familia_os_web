import { NextResponse } from 'next/server'
import { createSupabaseAdmin } from '@/lib/supabase/admin'

const supabase = createSupabaseAdmin()

export async function POST(request: Request) {
  try {
    const payload = await request.json()

    // Evolution API envia eventos como MESSAGES_UPSERT ou messages.upsert
    const eventoTipo = payload.event || payload.type
    if (eventoTipo && !eventoTipo.toUpperCase().includes('MESSAGES')) {
      return NextResponse.json({ status: 'ignored', motivo: 'Evento não é de mensagem' })
    }

    const data = payload.data
    if (!data) {
      return NextResponse.json({ status: 'ignored', motivo: 'Dados ausentes' })
    }

    const key = data.key
    if (!key || key.fromMe) {
      // Ignora mensagens enviadas pelo próprio bot/instância
      return NextResponse.json({ status: 'ignored', motivo: 'Mensagem enviada por mim' })
    }

    // Extrai número do remetente
    const remoteJid = key.remoteJid || ''
    const numeroRemetente = remoteJid.replace('@s.whatsapp.net', '').replace(/\D/g, '')
    if (!numeroRemetente) {
      return NextResponse.json({ status: 'ignored', motivo: 'Número do remetente não identificado' })
    }

    // Extrai texto da mensagem
    const mensagemObj = data.message || {}
    const textoMensagem = (
      mensagemObj.conversation ||
      mensagemObj.extendedTextMessage?.text ||
      mensagemObj.buttonsResponseMessage?.selectedButtonId ||
      mensagemObj.listResponseMessage?.singleSelectReply?.selectedRowId ||
      ''
    ).trim()

    if (!textoMensagem) {
      return NextResponse.json({ status: 'ignored', motivo: 'Texto da mensagem vazio' })
    }

    const textoLower = textoMensagem.toLowerCase()

    // Identifica intenção de resposta
    let novoStatus: 'confirmado' | 'recusado' | null = null

    // Padrões de Confirmação
    if (
      textoLower === '1' ||
      textoLower.startsWith('1 ') ||
      textoLower.includes('confirm') ||
      textoLower.includes('sim') ||
      textoLower.includes('vou') ||
      textoLower.includes('estarei lá') ||
      textoLower.includes('com certeza')
    ) {
      novoStatus = 'confirmado'
    }
    // Padrões de Recusa
    else if (
      textoLower === '2' ||
      textoLower.startsWith('2 ') ||
      textoLower.includes('não') ||
      textoLower.includes('nao') ||
      textoLower.includes('recus') ||
      textoLower.includes('não vou') ||
      textoLower.includes('nao poderei') ||
      textoLower.includes('infelizmente')
    ) {
      novoStatus = 'recusado'
    }

    if (!novoStatus) {
      // Verifica se o remetente é um membro autenticado de alguma família em familialm.usuarios
      const ultimos8Membro = numeroRemetente.slice(-8)
      const { data: membros } = await supabase
        .from('usuarios')
        .select('id, familia_id, nome, perfil, telefone, ativo')
        .eq('ativo', true)

      const membroAutenticado = (membros || []).find((m: any) => {
        if (!m.telefone) return false
        const telMembro = String(m.telefone).replace(/\D/g, '')
        return telMembro.length >= 8 && telMembro.endsWith(ultimos8Membro)
      })

      if (!membroAutenticado) {
        return NextResponse.json({
          status: 'ignored',
          motivo: 'Número não autenticado como membro da família nem resposta de RSVP',
        })
      }

      const familiaMembro =
        membroAutenticado.familia_id || '00000000-0000-0000-0000-000000000001'
      const basesAi = [
        (process.env.AI_API_URL || process.env.NEXT_PUBLIC_AI_API_URL || 'http://familia-os-ai:8000').replace(/\/+$/, ''),
        'https://ai-familia.martel.page',
      ]

      let textoRespostaMuse = ''

      // Atalho de aprovação rápida via WhatsApp ("APROVAR" ou "RECUSAR")
      if (textoLower === 'aprovar' || textoLower === 'recusar') {
        for (const base of basesAi) {
          try {
            const ovRes = await fetch(
              `${base}/api/muse/overview?familia_id=${familiaMembro}&escopo=familia`
            )
            if (ovRes.ok) {
              const ov = await ovRes.json()
              const pendente = ov.aprovacoes_pendentes?.[0]
              if (pendente) {
                const decRes = await fetch(
                  `${base}/api/muse/approvals/${pendente.id}/decide`,
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      familia_id: familiaMembro,
                      decisao: textoLower,
                      decidido_por: membroAutenticado.nome,
                      perfil_decisor: membroAutenticado.perfil,
                    }),
                  }
                )
                const decJson = await decRes.json()
                textoRespostaMuse = decRes.ok
                  ? `✅ Decisão registrada (${decJson.status}): ${decJson.resultado_execucao || pendente.titulo_acao}`
                  : `⚠️ ${decJson.detail || 'Não foi possível decidir esta aprovação.'}`
              } else {
                textoRespostaMuse = 'Não há nenhuma ação pendente de aprovação na sua família no momento.'
              }
              break
            }
          } catch {}
        }
      } else {
        const usarEscopoFamilia = textoLower.includes('#familia') || textoLower.includes('#casa')
        const msgLimpa = textoMensagem.replace(/#(familia|casa)/gi, '').trim() || textoMensagem
        for (const base of basesAi) {
          try {
            const agRes = await fetch(`${base}/api/muse/agent`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                mensagem: msgLimpa,
                familia_id: familiaMembro,
                usuario_id: membroAutenticado.id,
                usuario_nome: membroAutenticado.nome,
                usuario_perfil: membroAutenticado.perfil,
                escopo: usarEscopoFamilia ? 'familia' : 'pessoal',
                superficie: 'whatsapp',
              }),
            })
            if (agRes.ok) {
              const agJson = await agRes.json()
              textoRespostaMuse = agJson.resposta || 'Pronto!'
              if (Array.isArray(agJson.aprovacoes_criadas) && agJson.aprovacoes_criadas.length > 0) {
                textoRespostaMuse += `\n\n🛡️ *Aprovação criada:* ${agJson.aprovacoes_criadas[0].titulo_acao}\nResponda *APROVAR* ou *RECUSAR*.`
              }
              break
            }
          } catch {}
        }
      }

      if (textoRespostaMuse) {
        const chaveTenant =
          familiaMembro !== '00000000-0000-0000-0000-000000000001'
            ? `evolution_whatsapp:${familiaMembro}`
            : 'evolution_whatsapp'
        let { data: cfgEvo } = await supabase
          .from('configuracoes_casa')
          .select('valor')
          .eq('id', chaveTenant)
          .maybeSingle()
        if (!cfgEvo && chaveTenant !== 'evolution_whatsapp') {
          const fb = await supabase
            .from('configuracoes_casa')
            .select('valor')
            .eq('id', 'evolution_whatsapp')
            .maybeSingle()
          cfgEvo = fb.data
        }
        if (cfgEvo?.valor?.serverUrl && cfgEvo?.valor?.apiKey) {
          const { serverUrl, apiKey, instanceName } = cfgEvo.valor
          await fetch(`${serverUrl}/message/sendText/${instanceName}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', apikey: apiKey },
            body: JSON.stringify({
              number: numeroRemetente,
              text: `_[Mensagem gerada pelo seu Agente IA Muse Soberano — Familia OS]_\n\n${textoRespostaMuse}`,
            }),
          })
        }
        return NextResponse.json({
          status: 'muse_replied',
          membro: membroAutenticado.nome,
        })
      }

      return NextResponse.json({ status: 'ignored', motivo: 'Resposta não conclusiva' })
    }

    // Localiza o convidado pendente comparando os últimos 8 dígitos do telefone
    // (para contornar variações de DDI 55, DDD e 9º dígito)
    const ultimos8Digitos = numeroRemetente.slice(-8)

    const { data: convidados, error: convError } = await supabase
      .from('convidados')
      .select('*, eventos(*)')
      .order('convite_enviado_em', { ascending: false })

    if (convError || !convidados) {
      return NextResponse.json({ status: 'error', erro: 'Erro ao buscar convidados' }, { status: 500 })
    }

    // Encontra o convidado mais recente com esse telefone
    const convidadoAlvo = convidados.find((c) => {
      if (!c.telefone) return false
      const telLimpo = c.telefone.replace(/\D/g, '')
      return telLimpo.endsWith(ultimos8Digitos)
    })

    if (!convidadoAlvo) {
      return NextResponse.json({ status: 'ignored', motivo: 'Convidado não encontrado para este telefone' })
    }

    // Atualiza status do convidado no banco
    const { error: upError } = await supabase
      .from('convidados')
      .update({
        status: novoStatus,
        resposta_texto: textoMensagem,
      })
      .eq('id', convidadoAlvo.id)

    if (upError) throw upError

    // Envia réplica de confirmação via Evolution API
    try {
      const { data: configData } = await supabase
        .from('configuracoes_casa')
        .select('valor')
        .eq('id', 'evolution_whatsapp')
        .maybeSingle()

      if (configData?.valor?.serverUrl && configData?.valor?.apiKey) {
        const { serverUrl, apiKey, instanceName } = configData.valor
        const nomeEvento = convidadoAlvo.eventos?.nome || 'o evento'

        const textoResposta =
          novoStatus === 'confirmado'
            ? `🎉 Que ótimo, *${convidadoAlvo.nome}*! Sua presença no evento *${nomeEvento}* foi *CONFIRMADA* com sucesso!\n\nEstamos ansiosos para celebrar com você! Até lá! ✨`
            : `🙏 Entendido, *${convidadoAlvo.nome}*! Registramos que você não poderá comparecer ao evento *${nomeEvento}*.\n\nMuito obrigado por nos avisar! Sentiremos sua falta!`

        await fetch(`${serverUrl}/message/sendText/${instanceName}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: apiKey,
          },
          body: JSON.stringify({
            number: numeroRemetente,
            text: textoResposta,
          }),
        })
      }
    } catch (errReplica) {
      console.error('Erro ao enviar réplica automática:', errReplica)
    }

    return NextResponse.json({
      status: 'success',
      convidadoId: convidadoAlvo.id,
      nome: convidadoAlvo.nome,
      novoStatus,
      resposta: textoMensagem,
    })
  } catch (err: any) {
    console.error('Erro no webhook do WhatsApp:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
