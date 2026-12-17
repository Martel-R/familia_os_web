import { NextResponse } from 'next/server'
import { createSupabaseAdmin, DEFAULT_FAMILIA_ID } from '@/lib/supabase/admin'

const supabase = createSupabaseAdmin()

async function obterConfiguracao(familiaId?: string | null) {
  const configId =
    !familiaId || familiaId === DEFAULT_FAMILIA_ID
      ? 'evolution_whatsapp'
      : `evolution_whatsapp:${familiaId}`

  let { data } = await supabase
    .from('configuracoes_casa')
    .select('valor')
    .eq('id', configId)
    .maybeSingle()

  if (!data && configId !== 'evolution_whatsapp') {
    const fallback = await supabase
      .from('configuracoes_casa')
      .select('valor')
      .eq('id', 'evolution_whatsapp')
      .maybeSingle()
    data = fallback.data
  }

  if (!data?.valor?.serverUrl || !data?.valor?.apiKey) {
    throw new Error('Evolution API não configurada. Configure o servidor e a API Key primeiro.')
  }
  return data.valor
}

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { acao, familiaId } = body // 'create' | 'connect' | 'status' | 'logout'
    const config = await obterConfiguracao(familiaId)
    const { serverUrl, apiKey, instanceName } = config

    const headers = {
      'Content-Type': 'application/json',
      apikey: apiKey,
    }

    if (acao === 'create') {
      // POST /instance/create
      const webhookUrl = 'https://familia.martel.page/api/webhooks/whatsapp'
      const res = await fetch(`${serverUrl}/instance/create`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          instanceName: instanceName,
          token: apiKey,
          qrcode: true,
          integration: 'WHATSAPP-BAILEYS',
          webhook: {
            enabled: true,
            url: webhookUrl,
            byEvents: false,
            events: ['MESSAGES_UPSERT'],
          },
        }),
      })

      const data = await res.json()
      return NextResponse.json(data)
    }

    if (acao === 'connect') {
      // GET /instance/connect/{instanceName}
      const res = await fetch(`${serverUrl}/instance/connect/${instanceName}`, {
        method: 'GET',
        headers,
      })

      const data = await res.json()
      return NextResponse.json(data)
    }

    if (acao === 'status') {
      // GET /instance/connectionState/{instanceName}
      const res = await fetch(`${serverUrl}/instance/connectionState/${instanceName}`, {
        method: 'GET',
        headers,
      })

      const data = await res.json()
      return NextResponse.json(data)
    }

    if (acao === 'logout') {
      // DELETE /instance/logout/{instanceName}
      const res = await fetch(`${serverUrl}/instance/logout/${instanceName}`, {
        method: 'DELETE',
        headers,
      })

      const data = await res.json()
      return NextResponse.json(data)
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
