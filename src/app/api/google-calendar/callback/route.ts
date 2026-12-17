import { NextRequest, NextResponse } from 'next/server'
import { getGoogleOAuthCredentials, getPublicOrigin } from '@/lib/google-calendar'
import { createSupabaseAdmin, DEFAULT_FAMILIA_ID } from '@/lib/supabase/admin'

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')
  const errorParam = req.nextUrl.searchParams.get('error')
  const stateParam = req.nextUrl.searchParams.get('state')

  const origin = getPublicOrigin(req)
  const safePath =
    stateParam && stateParam.startsWith('/') && !stateParam.startsWith('//')
      ? stateParam
      : '/eventos'
  const redirectPage = `${origin}${safePath}`

  if (errorParam || !code) {
    return NextResponse.redirect(`${redirectPage}?google_error=${encodeURIComponent(errorParam || 'Autorização negada')}`)
  }

  const { clientId, clientSecret } = getGoogleOAuthCredentials()
  const redirectUri = `${origin}/api/google-calendar/callback`

  try {
    // 1. Trocar o authorization code por tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
    })

    const tokenData = await tokenRes.json()
    if (!tokenRes.ok) {
      throw new Error(tokenData.error_description || 'Erro ao trocar código por token.')
    }

    // 2. Obter e-mail da conta Google conectada
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    })
    const userInfo = await userInfoRes.json()
    const emailGoogle = userInfo.email || 'conta.google@familia.com'

    // 3. Salvar no Supabase preservando refresh_token anterior caso o Google não envie novo
    const expiresAt = new Date(Date.now() + (tokenData.expires_in || 3600) * 1000).toISOString()
    const nowIso = new Date().toISOString()
    const supabaseAdmin = createSupabaseAdmin()

    const { data: existente } = await supabaseAdmin
      .from('integracoes_google')
      .select('id, refresh_token, familia_id')
      .eq('email', emailGoogle)
      .order('atualizado_em', { ascending: false })
      .limit(1)
      .maybeSingle()

    const refreshTokenFinal = tokenData.refresh_token || existente?.refresh_token || null

    let dbError = null

    if (existente?.id) {
      const { error } = await supabaseAdmin
        .from('integracoes_google')
        .update({
          access_token: tokenData.access_token,
          refresh_token: refreshTokenFinal,
          token_expires_at: expiresAt,
          ativo: true,
          atualizado_em: nowIso,
        })
        .eq('id', existente.id)
      dbError = error
    } else {
      const payload = {
        email: emailGoogle,
        familia_id: DEFAULT_FAMILIA_ID,
        access_token: tokenData.access_token,
        refresh_token: refreshTokenFinal,
        token_expires_at: expiresAt,
        ativo: true,
        atualizado_em: nowIso,
      }
      const { error: upsertErr } = await supabaseAdmin
        .from('integracoes_google')
        .upsert(payload, { onConflict: 'email' })

      if (upsertErr) {
        const { error: insertErr } = await supabaseAdmin
          .from('integracoes_google')
          .insert(payload)
        dbError = insertErr
      }
    }

    if (dbError) {
      console.error('Erro ao salvar tokens no banco:', dbError)
    }

    return NextResponse.redirect(`${redirectPage}?google_connected=true&email=${encodeURIComponent(emailGoogle)}`)
  } catch (err: any) {
    console.error('Falha no callback do Google:', err)
    return NextResponse.redirect(`${redirectPage}?google_error=${encodeURIComponent(err.message)}`)
  }
}
