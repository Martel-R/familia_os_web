'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import styles from './layout.module.css'

interface ItemNavegacao {
  rotulo: string
  caminho: string
  icone: string
  destaque?: boolean
  selo?: string
  corAtiva?: 'emerald' | 'blue'
}

const ITENS_MENU: ItemNavegacao[] = [
  { rotulo: 'Início da Casa', caminho: '/', icone: '🏡', corAtiva: 'emerald' },
  { rotulo: 'Conversar com a Ev', caminho: '/muse', icone: '✨', destaque: true, selo: 'IA', corAtiva: 'emerald' },
  { rotulo: 'Casa Inteligente', caminho: '/automacao', icone: '💡', corAtiva: 'emerald' },
  { rotulo: 'Finanças', caminho: '/financas', icone: '💰', corAtiva: 'blue' },
  { rotulo: 'Compras & Lista', caminho: '/compras', icone: '🛒', corAtiva: 'emerald' },
  { rotulo: 'Rotinas & Moedas', caminho: '/rotinas', icone: '⭐', corAtiva: 'blue' },
  { rotulo: 'Agenda & Eventos', caminho: '/eventos', icone: '📅', corAtiva: 'blue' },
  { rotulo: 'Membros da Família', caminho: '/usuarios', icone: '👨‍👩‍👧‍👦', corAtiva: 'blue' },
  { rotulo: 'Saúde & Cuidados', caminho: '/saude', icone: '🩺', corAtiva: 'emerald' },
  { rotulo: 'Itens da Casa', caminho: '/inventario', icone: '📦', corAtiva: 'blue' },
  { rotulo: 'Contatos Úteis', caminho: '/contatos', icone: '📞', corAtiva: 'blue' },
  { rotulo: 'Cofre da Família', caminho: '/cofre', icone: '🔐', corAtiva: 'blue' },
  { rotulo: 'Vínculos & Contas', caminho: '/vinculos', icone: '🔗', corAtiva: 'emerald' },
  { rotulo: 'Mural de Fotos', caminho: '/mural', icone: '🖼️', corAtiva: 'blue' },
]

interface SidebarProps {
  mobileOpen?: boolean
  onCloseMobile?: () => void
}

export function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
  const pathname = usePathname()

  return (
    <>
      {mobileOpen && (
        <div
          className={styles.sidebarBackdrop}
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.logoArea}>
          <div className={styles.logoIcon}>F</div>
          <div>
            <div className={styles.logoTitle}>Familia OS</div>
            <div className={styles.logoSubtitle}>Nossa casa em harmonia</div>
          </div>
        </div>

        <nav className={styles.nav}>
          {ITENS_MENU.map((item) => {
            const ativo = pathname === item.caminho
            const activeClass = ativo
              ? item.corAtiva === 'emerald'
                ? styles.navItemActiveEmerald
                : styles.navItemActiveBlue
              : item.destaque
              ? styles.navItemEvIdle
              : ''

            return (
              <Link
                key={item.caminho}
                href={item.caminho}
                onClick={onCloseMobile}
                className={`${styles.navItem} ${activeClass}`}
              >
                <span style={{ fontSize: '1.05rem', lineHeight: 1 }}>{item.icone}</span>
                <span style={{ flex: 1 }}>{item.rotulo}</span>
                {item.selo && (
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '9999px',
                      backgroundColor: ativo ? '#059669' : '#d1fae5',
                      color: ativo ? '#ffffff' : '#047857',
                    }}
                  >
                    {item.selo}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        <div
          style={{
            marginTop: '18px',
            padding: '14px',
            borderRadius: '18px',
            background: 'linear-gradient(135deg, #f8fafc 0%, #ecfdf5 100%)',
            border: '1px solid #d1fae5',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0f172a' }}>
              📱 App no Celular
            </span>
            <span
              style={{
                fontSize: '0.66rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '9999px',
                backgroundColor: '#ffffff',
                color: '#047857',
                border: '1px solid #a7f3d0',
              }}
            >
              Android
            </span>
          </div>
          <span style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.4 }}>
            Tenha a Ev e toda a organização da casa sempre no bolso.
          </span>
          <a
            href="/api/download/apk"
            download="familia-os.apk"
            className="btn btn-emerald"
            style={{
              width: '100%',
              padding: '9px 12px',
              fontSize: '0.8rem',
              borderRadius: '12px',
              textAlign: 'center',
              textDecoration: 'none',
            }}
          >
            <span>📲 Baixar App (.APK)</span>
          </a>
        </div>
      </aside>
    </>
  )
}
