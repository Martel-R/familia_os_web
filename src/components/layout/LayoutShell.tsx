'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import styles from './layout.module.css'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { ChatFlutuante } from '@/components/chat/ChatFlutuante'
import { AdminAccountLinksModal } from '@/components/onboarding/AdminAccountLinksModal'
import { FamiliaProvider } from '@/lib/tenant/FamiliaContext'
import { VaultProvider } from '@/lib/crypto/VaultContext'

export function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const isLoginPage = pathname === '/login'
  const isMusePage = pathname === '/muse'

  if (isLoginPage) {
    return (
      <FamiliaProvider>
        <VaultProvider>
          <div
            style={{
              minHeight: '100vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'linear-gradient(135deg, #f8fafc 0%, #ecfdf5 55%, #eff6ff 100%)',
              color: '#0f172a',
            }}
          >
            {children}
          </div>
        </VaultProvider>
      </FamiliaProvider>
    )
  }

  return (
    <FamiliaProvider>
      <VaultProvider>
        <div className={styles.container}>
          <Sidebar
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
          />
          <div className={styles.mainArea}>
            <Header onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)} />
            <main className={styles.conteudo}>{children}</main>
          </div>
          {!isMusePage && <ChatFlutuante />}
          <AdminAccountLinksModal />
        </div>
      </VaultProvider>
    </FamiliaProvider>
  )
}
