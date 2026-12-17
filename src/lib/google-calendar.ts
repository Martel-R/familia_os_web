import { createSupabaseAdmin, DEFAULT_FAMILIA_ID } from '@/lib/supabase/admin'
import { NextRequest } from 'next/server'

export function getGoogleOAuthCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID || ''
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || ''
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://familia.martel.page'
  const redirectUri = `${appUrl}/api/google-calendar/callback`

  return {
    clientId,
    clientSecret,
    redirectUri,
  }
}

export function getPublicOrigin(req: NextRequest): string {
  // 1. Query param origin explicitamente enviado pelo navegador (window.location.origin)
  const paramOrigin = req.nextUrl.searchParams.get('origin')
  if (paramOrigin && paramOrigin.startsWith('http')) {
    return paramOrigin.replace(/\/$/, '')
  }

  // 2. Variável de ambiente de produção
  if (process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes('localhost')) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')
  }

  // 3. Headers de proxy reverso (Cloudflare Tunnel / Nginx)
  const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host')
  const forwardedProto = req.headers.get('x-forwarded-proto') || (forwardedHost?.includes('localhost') ? 'http' : 'https')

  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`.replace(/\/$/, '')
  }

  return req.nextUrl.origin.replace(/\/$/, '')
}

export function gerarAuthUrlGoogle(
  redirectUriOverride?: string,
  state?: string,
  loginHint?: string
): string {
  const { clientId, redirectUri } = getGoogleOAuthCredentials()
  const uri = redirectUriOverride || redirectUri

  const scopes = [
    'https://www.googleapis.com/auth/gmail.modify',
    'https://www.googleapis.com/auth/gmail.compose',
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/contacts.readonly',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
  ].join(' ')

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: uri,
    response_type: 'code',
    scope: scopes,
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent',
  })

  if (state) {
    params.set('state', state)
  }
  if (loginHint) {
    params.set('login_hint', loginHint)
  }

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
}

export async function renovarAccessTokenSeNecessario(integracao: any): Promise<string> {
  const agora = new Date()
  const expiraEm = integracao.token_expires_at ? new Date(integracao.token_expires_at) : null

  // Se o token ainda tem mais de 5 minutos de validade, usa o atual
  if (expiraEm && expiraEm.getTime() - agora.getTime() > 5 * 60 * 1000) {
    return integracao.access_token
  }

  if (!integracao.refresh_token) {
    return integracao.access_token
  }

  const { clientId, clientSecret } = getGoogleOAuthCredentials()

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: integracao.refresh_token,
      grant_type: 'refresh_token',
    }),
  })

  const dados = await response.json()
  if (!response.ok) {
    throw new Error(dados.error_description || 'Falha ao renovar token do Google Calendar.')
  }

  const novoExpiresAt = new Date(Date.now() + (dados.expires_in || 3600) * 1000).toISOString()
  const supabaseAdmin = createSupabaseAdmin()

  await supabaseAdmin
    .from('integracoes_google')
    .update({
      access_token: dados.access_token,
      token_expires_at: novoExpiresAt,
      atualizado_em: new Date().toISOString(),
    })
    .eq('id', integracao.id)

  return dados.access_token
}

export interface DiagnosedGoogleAccount {
  email: string
  valid: boolean
  hasGmail: boolean
  hasCalendar: boolean
  needsReconnect: boolean
  reason: string
  updatedAt?: string
  accessToken?: string
  scopes?: string
  error?: string | null
}

export interface DiagnoseGoogleOptions {
  includeInternalTokens?: boolean
  forceRefresh?: boolean
  familiaId?: string
}

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

export async function diagnoseAndRefreshGoogleAccounts(
  optionsOrIncludeTokens: boolean | DiagnoseGoogleOptions = false
): Promise<{
  configured: boolean
  accounts: DiagnosedGoogleAccount[]
}> {
  const opts: DiagnoseGoogleOptions =
    typeof optionsOrIncludeTokens === 'boolean'
      ? { includeInternalTokens: optionsOrIncludeTokens }
      : optionsOrIncludeTokens

  const includeInternalTokens = Boolean(opts.includeInternalTokens)
  const forceRefresh = Boolean(opts.forceRefresh)
  const familiaId = opts.familiaId?.trim()

  const { clientId, clientSecret } = getGoogleOAuthCredentials()
  const isConfigured = Boolean(clientId && clientSecret)
  const supabaseAdmin = createSupabaseAdmin()

  let query = supabaseAdmin
    .from('integracoes_google')
    .select('*')
    .eq('ativo', true)
    .order('atualizado_em', { ascending: false })

  if (familiaId && UUID_REGEX.test(familiaId)) {
    if (familiaId === DEFAULT_FAMILIA_ID) {
      query = query.or(`familia_id.eq.${DEFAULT_FAMILIA_ID},familia_id.is.null`)
    } else {
      query = query.or(
        `familia_id.eq.${familiaId},familia_id.eq.${DEFAULT_FAMILIA_ID},familia_id.is.null`
      )
    }
  }

  const { data, error } = await query

  if (error || !data || data.length === 0) {
    return { configured: isConfigured, accounts: [] }
  }

  const seenEmails = new Set<string>()
  const uniqueRows = data.filter((row: any) => {
    const key = String(row.email || '').trim().toLowerCase()
    if (!key || seenEmails.has(key)) return false
    seenEmails.add(key)
    return true
  })

  const results: DiagnosedGoogleAccount[] = []

  for (const row of uniqueRows) {
    const email = String(row.email || '').trim()
    let accessToken = String(row.access_token || '')
    const refreshToken = String(row.refresh_token || '')
    const expiraEm = row.token_expires_at ? new Date(row.token_expires_at) : null
    const faltaPouco = !expiraEm || expiraEm.getTime() - Date.now() < 5 * 60 * 1000

    let valid = false
    let scopes = ''
    let errorReason = ''
    let rawError: string | null = null

    const fetchTokenScopes = async (token: string): Promise<{ ok: boolean; scope: string }> => {
      try {
        const ti = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`
        )
        if (!ti.ok) return { ok: false, scope: '' }
        const tid = await ti.json()
        return { ok: true, scope: String(tid.scope || '') }
      } catch {
        return { ok: false, scope: '' }
      }
    }

    const performRefresh = async (): Promise<boolean> => {
      if (!isConfigured || !refreshToken) return false
      try {
        const tr = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: refreshToken,
            grant_type: 'refresh_token',
          }),
        })
        const td = await tr.json()
        if (tr.ok && td.access_token) {
          accessToken = String(td.access_token)
          scopes = String(td.scope || '')
          valid = true
          rawError = null
          const novoExpiresAt = new Date(
            Date.now() + (Number(td.expires_in) || 3600) * 1000
          ).toISOString()
          await supabaseAdmin
            .from('integracoes_google')
            .update({
              access_token: accessToken,
              token_expires_at: novoExpiresAt,
              atualizado_em: new Date().toISOString(),
            })
            .eq('id', row.id)

          if (!scopes) {
            const info = await fetchTokenScopes(accessToken)
            if (info.ok) scopes = info.scope
          }
          return true
        }
        rawError = String(td.error_description || td.error || 'invalid_grant')
        errorReason = 'Autorização expirada no Google — clique em Reconectar'
        return false
      } catch (err: unknown) {
        rawError = err instanceof Error ? err.message : 'refresh_failed'
        errorReason = 'Falha ao validar token Google'
        return false
      }
    }

    if (isConfigured && refreshToken && (forceRefresh || faltaPouco || !accessToken)) {
      await performRefresh()
    }

    if (!valid && accessToken && !errorReason) {
      const info = await fetchTokenScopes(accessToken)
      if (info.ok) {
        scopes = info.scope
        valid = true
      } else if (isConfigured && refreshToken) {
        await performRefresh()
      } else {
        rawError = 'token_expired'
        errorReason = 'Autorização expirada no Google — clique em Reconectar'
      }
    }

    if (!valid && !errorReason) {
      rawError = rawError || (!refreshToken ? 'missing_refresh_token' : 'invalid_grant')
      errorReason = 'Autorização expirada no Google — clique em Reconectar'
    }

    const hasGmail = valid && (scopes.includes('gmail') || scopes.includes('mail.google.com'))
    const hasCalendar = valid && scopes.includes('calendar')
    const needsReconnect = !valid || !hasGmail || !hasCalendar

    let reason = 'Gmail e Google Agenda 100% ativos para a Ev'
    if (!valid) {
      reason = errorReason || 'Autorização expirada no Google — clique em Reconectar'
    } else if (!hasGmail && !hasCalendar) {
      reason = 'Faltam permissões de Gmail e Google Agenda — clique em Reconectar'
    } else if (!hasGmail) {
      reason = 'Agenda ativa, falta liberar permissão de E-mail (Gmail)'
    } else if (!hasCalendar) {
      reason = 'Gmail ativo, falta liberar permissão da Google Agenda'
    }

    const item: DiagnosedGoogleAccount = {
      email,
      valid,
      hasGmail,
      hasCalendar,
      needsReconnect,
      reason,
      updatedAt: row.atualizado_em,
    }
    if (includeInternalTokens) {
      item.accessToken = valid ? accessToken : ''
      item.scopes = scopes
      item.error = valid ? null : rawError || errorReason
    }
    results.push(item)
  }

  return { configured: isConfigured, accounts: results }
}
