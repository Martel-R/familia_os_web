const AI_BASE_URL =
  process.env.NEXT_PUBLIC_AI_SERVICE_URL || 'https://ai-familia.martel.page'

export interface PerfilVozEvWeb {
  id: string
  rotulo: string
  frasePrevia: string
}

export const VOZ_EV_PADRAO = 'fofinha_doce'

export const VOZES_FOFINHAS_EV: PerfilVozEvWeb[] = [
  {
    id: 'fofinha_doce',
    rotulo: '🌸 Mel • Fofinha & Doce (Padrão)',
    frasePrevia: 'Oii família! Eu sou a Ev, com a minha voz nova bem fofinha e carinhosa!',
  },
  {
    id: 'mascote_kawaii',
    rotulo: '🎀 Pipoca • Mascotinha Kawaii',
    frasePrevia: 'Oii! Eu sou a Ev mascotinha! Prontinha pra cuidar da nossa casa!',
  },
  {
    id: 'jovem_animada',
    rotulo: '✨ Bia • Jovem & Animada',
    frasePrevia: 'Oi pessoal! Aqui é a Ev! O que vamos organizar juntos hoje?',
  },
  {
    id: 'meiga_suave',
    rotulo: '💖 Luna • Meiga & Calminha',
    frasePrevia: 'Olá! Eu sou a Ev. Estou aqui pertinho sempre que você precisar.',
  },
  {
    id: 'natural_clara',
    rotulo: '🌿 Clara • Natural & Simpática',
    frasePrevia: 'Olá família! Tudo certinho por aqui, pode contar comigo!',
  },
]

let audioAtual: HTMLAudioElement | null = null
let urlBlobAtual: string | null = null

export function normalizarVozEvId(voz?: string | null): string {
  if (!voz) return VOZ_EV_PADRAO
  if (VOZES_FOFINHAS_EV.some((v) => v.id === voz)) return voz
  if (voz.toLowerCase().includes('thalita')) return 'jovem_animada'
  return VOZ_EV_PADRAO
}

export function pararVozFofinhaEv(): void {
  if (audioAtual) {
    try {
      audioAtual.pause()
      audioAtual.currentTime = 0
    } catch {}
    audioAtual = null
  }
  if (urlBlobAtual) {
    try {
      URL.revokeObjectURL(urlBlobAtual)
    } catch {}
    urlBlobAtual = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
}

export async function falarComVozFofinhaEv(
  texto: string,
  vozId?: string | null,
  callbacks?: {
    onStart?: () => void
    onEnd?: () => void
    onError?: () => void
  }
): Promise<void> {
  if (typeof window === 'undefined' || !texto.trim()) return
  pararVozFofinhaEv()
  const idResolvido = normalizarVozEvId(vozId)

  try {
    const resp = await fetch(`${AI_BASE_URL}/api/muse/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto, voz_id: idResolvido }),
    })
    if (resp.ok) {
      const blob = await resp.blob()
      if (blob.size > 200) {
        urlBlobAtual = URL.createObjectURL(blob)
        const player = new Audio(urlBlobAtual)
        audioAtual = player
        player.onplay = () => callbacks?.onStart?.()
        player.onended = () => {
          pararVozFofinhaEv()
          callbacks?.onEnd?.()
        }
        player.onerror = () => {
          pararVozFofinhaEv()
          callbacks?.onError?.()
        }
        await player.play()
        return
      }
    }
  } catch {
    // Fallback offline para speechSynthesis com pitch mais fofinho
  }

  if ('speechSynthesis' in window) {
    const utter = new SpeechSynthesisUtterance(texto)
    utter.lang = 'pt-BR'
    utter.pitch = idResolvido === 'mascote_kawaii' ? 1.35 : 1.24
    utter.rate = 1.05
    utter.onstart = () => callbacks?.onStart?.()
    utter.onend = () => callbacks?.onEnd?.()
    utter.onerror = () => callbacks?.onError?.()
    window.speechSynthesis.speak(utter)
  } else {
    callbacks?.onEnd?.()
  }
}
