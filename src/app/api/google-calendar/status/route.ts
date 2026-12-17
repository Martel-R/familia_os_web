import { NextRequest, NextResponse } from 'next/server'
import { connection } from 'next/server'
import { diagnoseAndRefreshGoogleAccounts } from '@/lib/google-calendar'

export async function GET(req: NextRequest) {
  await connection()
  try {
    const familiaId =
      req.nextUrl.searchParams.get('familiaId') ||
      req.nextUrl.searchParams.get('familia_id') ||
      undefined

    const { configured, accounts } = await diagnoseAndRefreshGoogleAccounts({
      includeInternalTokens: false,
      familiaId,
    })
    const validAccounts = accounts.filter((a) => a.valid)
    const primary = validAccounts[0] || accounts[0]

    return NextResponse.json({
      configured,
      connected: validAccounts.length > 0,
      email: primary?.email || null,
      hasGmail: validAccounts.some((a) => a.hasGmail),
      hasCalendar: validAccounts.some((a) => a.hasCalendar),
      needsAttention: accounts.some((a) => a.needsReconnect),
      updatedAt: primary?.updatedAt,
      accounts,
    })
  } catch (err: any) {
    return NextResponse.json({
      configured: false,
      connected: false,
      accounts: [],
      error: err?.message || 'Erro ao consultar status Google',
    })
  }
}
