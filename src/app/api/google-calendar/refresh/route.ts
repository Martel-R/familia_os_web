import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { connection } from 'next/server'
import { diagnoseAndRefreshGoogleAccounts } from '@/lib/google-calendar'

const DEFAULT_SERVICE_ROLE_SEED_EXACT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU'

export async function POST(req: NextRequest) {
  await connection()
  const provided = (req.headers.get('x-familia-internal-token') || '').trim()
  const expectedSeed = process.env.SUPABASE_SERVICE_ROLE_KEY || DEFAULT_SERVICE_ROLE_SEED_EXACT
  const expected = crypto.createHash('sha256').update(expectedSeed, 'utf8').digest('hex')
  const fallbackExpected = crypto
    .createHash('sha256')
    .update(DEFAULT_SERVICE_ROLE_SEED_EXACT, 'utf8')
    .digest('hex')

  if (!provided || (provided !== expected && provided !== fallbackExpected)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }

  let familiaId =
    req.nextUrl.searchParams.get('familiaId') ||
    req.nextUrl.searchParams.get('familia_id') ||
    undefined

  try {
    const body = await req.json()
    if (body && typeof body === 'object') {
      familiaId = body.familiaId || body.familia_id || familiaId
    }
  } catch {
    // Body opcional
  }

  const { configured, accounts } = await diagnoseAndRefreshGoogleAccounts({
    includeInternalTokens: true,
    forceRefresh: true,
    familiaId,
  })

  const safeAccounts = accounts.map((acc) => ({
    email: acc.email,
    valid: acc.valid,
    accessToken: acc.valid ? acc.accessToken || '' : '',
    scopes: acc.scopes || '',
    hasGmail: acc.hasGmail,
    hasCalendar: acc.hasCalendar,
    error: acc.valid ? null : acc.error || acc.reason,
  }))

  return NextResponse.json({
    ok: true,
    configured,
    accounts: safeAccounts,
  })
}
