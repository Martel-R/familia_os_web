import { NextRequest, NextResponse } from 'next/server'

type RouteContext = {
  params: Promise<{ path: string[] }>
}

function getCandidateBaseUrls(): string[] {
  const primary = (
    process.env.AI_API_URL ||
    process.env.NEXT_PUBLIC_AI_API_URL ||
    'http://familia-os-ai:8000'
  ).replace(/\/+$/, '')

  return Array.from(
    new Set([
      primary,
      'https://ai-familia.martel.page',
      'http://127.0.0.1:8001',
    ])
  )
}

async function proxyMuseRequest(req: NextRequest, context: RouteContext) {
  try {
    const { path } = await context.params
    const rawSubPath = Array.isArray(path) ? path.join('/') : String(path || '')
    const subPath = rawSubPath === 'chat' ? 'agent' : rawSubPath
    const urlObj = new URL(req.url)
    const search = urlObj.search || ''

    const method = req.method.toUpperCase()
    const hasBody = method !== 'GET' && method !== 'HEAD'
    const rawBody = hasBody ? await req.arrayBuffer() : undefined

    const forwardHeaders: Record<string, string> = {}
    const contentType = req.headers.get('content-type')
    if (contentType) {
      forwardHeaders['content-type'] = contentType
    }
    const accept = req.headers.get('accept')
    if (accept) {
      forwardHeaders['accept'] = accept
    }

    const bases = getCandidateBaseUrls()
    let lastStatus = 502
    let lastText = 'Serviço da Ev Soberana indisponível.'
    let lastContentType = 'application/json'

    for (const base of bases) {
      const targetUrl = `${base}/api/muse/${subPath}${search}`
      try {
        const res = await fetch(targetUrl, {
          method,
          headers: forwardHeaders,
          body: hasBody && rawBody && rawBody.byteLength > 0 ? rawBody : undefined,
          cache: 'no-store',
        })

        const respText = await res.text()
        const respCt = res.headers.get('content-type') || 'application/json'

        if (res.ok) {
          return new NextResponse(respText, {
            status: res.status,
            headers: { 'content-type': respCt },
          })
        }

        lastStatus = res.status
        lastText = respText
        lastContentType = respCt

        // Se for erro de validação/regra de negócio (400, 401, 403, 422), retorna imediatamente
        if (res.status !== 404 && res.status < 500) {
          return new NextResponse(respText, {
            status: res.status,
            headers: { 'content-type': respCt },
          })
        }
      } catch (err: unknown) {
        lastText = JSON.stringify({
          error:
            err instanceof Error
              ? err.message
              : 'Falha de conexão com o motor Ev IA.',
        })
      }
    }

    return new NextResponse(lastText, {
      status: lastStatus,
      headers: { 'content-type': lastContentType },
    })
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Erro interno no proxy da Ev Soberana.',
      },
      { status: 500 }
    )
  }
}

export async function GET(req: NextRequest, context: RouteContext) {
  return proxyMuseRequest(req, context)
}

export async function POST(req: NextRequest, context: RouteContext) {
  return proxyMuseRequest(req, context)
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  return proxyMuseRequest(req, context)
}

export async function PUT(req: NextRequest, context: RouteContext) {
  return proxyMuseRequest(req, context)
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  return proxyMuseRequest(req, context)
}
