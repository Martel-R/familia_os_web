'use client'

import React, { useId } from 'react'
import styles from './muse.module.css'

export type MuseEspecie =
  | 'corujinha'
  | 'raposinha'
  | 'robozinho'
  | 'gatinho'
  | 'fantasminha'
  | 'orbe_magico'

export type MuseOlhos =
  | 'fofos_brilhantes'
  | 'felizes'
  | 'inteligentes'
  | 'estrelinhas'

export type MuseAcessorio =
  | 'nenhum'
  | 'oculos_nerd'
  | 'fones_ouvido'
  | 'coroa'
  | 'chapeu_mago'
  | 'lacinho'
  | 'antena_luminosa'

export type MuseExpressao = 'sorridente' | 'curioso' | 'zen' | 'animado'

export type MuseAvatarState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'celebrating'

export type MuseEscopo = 'pessoal' | 'familia'

export interface MuseAvatarConfig {
  especie: MuseEspecie
  corPrincipal: string
  corSecundaria: string
  olhos: MuseOlhos
  acessorio: MuseAcessorio
  expressaoPadrao: MuseExpressao
}

export const DEFAULT_AVATAR_FAMILIA: MuseAvatarConfig = {
  especie: 'corujinha',
  corPrincipal: '#10b981',
  corSecundaria: '#3b82f6',
  olhos: 'fofos_brilhantes',
  acessorio: 'oculos_nerd',
  expressaoPadrao: 'sorridente',
}

export const DEFAULT_AVATAR_PESSOAL: MuseAvatarConfig = {
  especie: 'raposinha',
  corPrincipal: '#6366f1',
  corSecundaria: '#ec4899',
  olhos: 'fofos_brilhantes',
  acessorio: 'fones_ouvido',
  expressaoPadrao: 'sorridente',
}

const VALID_ESPECIES: MuseEspecie[] = [
  'corujinha',
  'raposinha',
  'robozinho',
  'gatinho',
  'fantasminha',
  'orbe_magico',
]

const VALID_OLHOS: MuseOlhos[] = [
  'fofos_brilhantes',
  'felizes',
  'inteligentes',
  'estrelinhas',
]

const VALID_ACESSORIOS: MuseAcessorio[] = [
  'nenhum',
  'oculos_nerd',
  'fones_ouvido',
  'coroa',
  'chapeu_mago',
  'lacinho',
  'antena_luminosa',
]

const VALID_EXPRESSOES: MuseExpressao[] = [
  'sorridente',
  'curioso',
  'zen',
  'animado',
]

export function normalizeAvatarConfig(
  raw: unknown,
  escopo: MuseEscopo = 'familia'
): MuseAvatarConfig {
  const fallback =
    escopo === 'pessoal' ? DEFAULT_AVATAR_PESSOAL : DEFAULT_AVATAR_FAMILIA
  if (!raw || typeof raw !== 'object') {
    return { ...fallback }
  }
  const obj = raw as Record<string, unknown>
  const especie = VALID_ESPECIES.includes(obj.especie as MuseEspecie)
    ? (obj.especie as MuseEspecie)
    : fallback.especie
  const olhos = VALID_OLHOS.includes(obj.olhos as MuseOlhos)
    ? (obj.olhos as MuseOlhos)
    : fallback.olhos
  const acessorio = VALID_ACESSORIOS.includes(obj.acessorio as MuseAcessorio)
    ? (obj.acessorio as MuseAcessorio)
    : fallback.acessorio
  const expressaoPadrao = VALID_EXPRESSOES.includes(
    obj.expressaoPadrao as MuseExpressao
  )
    ? (obj.expressaoPadrao as MuseExpressao)
    : fallback.expressaoPadrao
  const corPrincipal =
    typeof obj.corPrincipal === 'string' && obj.corPrincipal.startsWith('#')
      ? obj.corPrincipal
      : fallback.corPrincipal
  const corSecundaria =
    typeof obj.corSecundaria === 'string' && obj.corSecundaria.startsWith('#')
      ? obj.corSecundaria
      : fallback.corSecundaria

  return {
    especie,
    corPrincipal,
    corSecundaria,
    olhos,
    acessorio,
    expressaoPadrao,
  }
}

interface MuseAvatarProps {
  config?: Partial<MuseAvatarConfig> | null
  state?: MuseAvatarState
  size?: number
  escopo?: MuseEscopo
  className?: string
}

export function MuseAvatar({
  config,
  state = 'idle',
  size = 140,
  escopo = 'familia',
  className = '',
}: MuseAvatarProps) {
  const uid = useId().replace(/:/g, '')
  const cfg = normalizeAvatarConfig(config, escopo)
  const {
    especie,
    corPrincipal,
    corSecundaria,
    olhos,
    acessorio,
    expressaoPadrao,
  } = cfg

  const bodyStateClass =
    state === 'listening'
      ? styles.bodyListening
      : state === 'thinking'
      ? styles.bodyThinking
      : state === 'speaking'
      ? styles.bodySpeaking
      : state === 'celebrating'
      ? styles.bodyCelebrating
      : styles.bodyIdle

  const eyesStateClass =
    state === 'listening'
      ? styles.eyesListening
      : state === 'thinking'
      ? styles.eyesThinking
      : styles.eyesBlink

  const isRobo = especie === 'robozinho'
  const isCoruja = especie === 'corujinha'

  const eyeColor = isRobo ? '#38bdf8' : '#1e1b4b'
  const cheekColor = isRobo ? '#38bdf8' : '#fb7185'

  const renderEyes = () => {
    // Em comemoração ou zen, olhinhos em arco feliz!
    if (state === 'celebrating' || olhos === 'felizes' || (state === 'idle' && expressaoPadrao === 'zen')) {
      const strokeCol = isRobo ? '#38bdf8' : '#1e1b4b'
      return (
        <g>
          <path
            d="M 67 97 Q 76 85 85 97"
            fill="none"
            stroke={strokeCol}
            strokeWidth="4.4"
            strokeLinecap="round"
          />
          <path
            d="M 115 97 Q 124 85 133 97"
            fill="none"
            stroke={strokeCol}
            strokeWidth="4.4"
            strokeLinecap="round"
          />
        </g>
      )
    }

    if (olhos === 'estrelinhas') {
      return (
        <g>
          <circle cx="76" cy="95" r="11.5" fill={eyeColor} />
          <circle cx="124" cy="95" r="11.5" fill={eyeColor} />
          <polygon
            points="76,86 78.6,91.8 84.8,92.3 80,96.4 81.5,102.5 76,99.2 70.5,102.5 72,96.4 67.2,92.3 73.4,91.8"
            fill="#fde047"
          />
          <polygon
            points="124,86 126.6,91.8 132.8,92.3 128,96.4 129.5,102.5 124,99.2 118.5,102.5 120,96.4 115.2,92.3 121.4,91.8"
            fill="#fde047"
          />
          <circle cx="71" cy="89" r="2.2" fill="#ffffff" />
          <circle cx="119" cy="89" r="2.2" fill="#ffffff" />
        </g>
      )
    }

    if (olhos === 'inteligentes') {
      return (
        <g>
          {/* Sobrancelhas simpáticas */}
          <path
            d="M 65 80 Q 76 76 86 81"
            fill="none"
            stroke={isRobo ? '#7dd3fc' : '#1e1b4b'}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M 114 81 Q 124 76 135 80"
            fill="none"
            stroke={isRobo ? '#7dd3fc' : '#1e1b4b'}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <ellipse cx="76" cy="95" rx="9.5" ry="10.5" fill={eyeColor} />
          <ellipse cx="124" cy="95" rx="9.5" ry="10.5" fill={eyeColor} />
          <circle cx="79" cy="91" r="3.6" fill="#ffffff" />
          <circle cx="127" cy="91" r="3.6" fill="#ffffff" />
          <circle cx="73" cy="99" r="1.6" fill="#ffffff" opacity="0.85" />
          <circle cx="121" cy="99" r="1.6" fill="#ffffff" opacity="0.85" />
        </g>
      )
    }

    // Padrão: fofos_brilhantes (kawaii com brilho duplo e íris colorida suave)
    return (
      <g>
        <circle cx="76" cy="95" r="11.5" fill={eyeColor} />
        <circle cx="124" cy="95" r="11.5" fill={eyeColor} />
        <circle cx="76" cy="97.5" r="6.5" fill={corSecundaria} opacity="0.45" />
        <circle cx="124" cy="97.5" r="6.5" fill={corSecundaria} opacity="0.45" />
        <circle cx="72.2" cy="90.8" r="4.3" fill="#ffffff" />
        <circle cx="120.2" cy="90.8" r="4.3" fill="#ffffff" />
        <circle cx="80.2" cy="99.5" r="2.1" fill="#ffffff" />
        <circle cx="128.2" cy="99.5" r="2.1" fill="#ffffff" />
      </g>
    )
  }

  const renderMouth = () => {
    if (isCoruja) {
      return (
        <g className={state === 'speaking' ? styles.mouthSpeaking : undefined}>
          {/* Biquinho fofo dourado da corujinha */}
          <polygon
            points="93,104 107,104 100,115"
            fill="#f59e0b"
            stroke="#d97706"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {(state === 'speaking' || state === 'celebrating' || expressaoPadrao === 'animado') && (
            <path
              d="M 95 112 Q 100 120 105 112 Z"
              fill="#fb7185"
            />
          )}
        </g>
      )
    }

    if (state === 'speaking') {
      return (
        <g className={styles.mouthSpeaking}>
          <ellipse
            cx="100"
            cy="114"
            rx="8.5"
            ry="7"
            fill={isRobo ? '#38bdf8' : '#be123c'}
          />
          {!isRobo && (
            <ellipse cx="100" cy="117" rx="5.5" ry="3.4" fill="#fb7185" />
          )}
        </g>
      )
    }

    if (state === 'celebrating' || expressaoPadrao === 'animado') {
      return (
        <g>
          <path
            d="M 89 110 Q 100 125 111 110 Z"
            fill={isRobo ? '#38bdf8' : '#be123c'}
          />
          {!isRobo && (
            <ellipse cx="100" cy="117" rx="5.5" ry="3.2" fill="#fb7185" />
          )}
        </g>
      )
    }

    if (state === 'listening' || expressaoPadrao === 'curioso') {
      return (
        <circle
          cx="100"
          cy="113"
          r="4.4"
          fill="none"
          stroke={isRobo ? '#38bdf8' : '#1e1b4b'}
          strokeWidth="3"
        />
      )
    }

    if (especie === 'gatinho' || especie === 'raposinha') {
      return (
        <g>
          <polygon points="97,105 103,105 100,109" fill="#fb7185" />
          <path
            d="M 91 112 Q 95.5 117 100 111 Q 104.5 117 109 112"
            fill="none"
            stroke="#1e1b4b"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )
    }

    return (
      <path
        d="M 90 111 Q 100 120 110 111"
        fill="none"
        stroke={isRobo ? '#38bdf8' : '#1e1b4b'}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    )
  }

  const renderSpeciesBody = () => {
    const gradMain = `url(#gradMain_${uid})`
    const gradSec = `url(#gradSec_${uid})`

    switch (especie) {
      case 'corujinha':
        return (
          <g>
            {/* Orelhinhas plumadas */}
            <path
              d="M 56 64 Q 48 38 72 52 Z"
              fill={corPrincipal}
            />
            <path
              d="M 144 64 Q 152 38 128 52 Z"
              fill={corPrincipal}
            />
            {/* Asinhas laterais fofinhas */}
            <ellipse
              cx="45"
              cy="116"
              rx="14"
              ry="26"
              transform="rotate(14 45 116)"
              fill={gradSec}
            />
            <ellipse
              cx="155"
              cy="116"
              rx="14"
              ry="26"
              transform="rotate(-14 155 116)"
              fill={gradSec}
            />
            {/* Corpo gordinho */}
            <ellipse cx="100" cy="110" rx="54" ry="56" fill={gradMain} />
            {/* Máscara facial em formato de coração suave */}
            <circle cx="77" cy="95" r="23" fill="#ffffff" opacity="0.92" />
            <circle cx="123" cy="95" r="23" fill="#ffffff" opacity="0.92" />
            {/* Barriguinha clara com peninhas */}
            <ellipse cx="100" cy="136" rx="33" ry="24" fill="#ffffff" opacity="0.86" />
            <path
              d="M 86 131 Q 91 137 96 131 M 96 131 Q 101 137 106 131 M 106 131 Q 111 137 116 131"
              fill="none"
              stroke={corSecundaria}
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.65"
            />
            <path
              d="M 91 142 Q 96 148 101 142 M 101 142 Q 106 148 111 142"
              fill="none"
              stroke={corSecundaria}
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.65"
            />
            {/* Patinhas fofas */}
            <ellipse cx="83" cy="166" rx="9" ry="5.5" fill="#f59e0b" />
            <ellipse cx="117" cy="166" rx="9" ry="5.5" fill="#f59e0b" />
          </g>
        )

      case 'raposinha':
        return (
          <g>
            {/* Rabinho felpudo com pontinha clara */}
            <path
              d="M 142 146 Q 182 132 172 102 Q 160 105 151 116 Z"
              fill={gradMain}
            />
            <path
              d="M 172 102 Q 166 113 158 112 Q 164 103 172 102 Z"
              fill="#ffffff"
            />
            {/* Orelhas grandes pontudas bicolores */}
            <polygon points="50,76 38,26 84,56" fill={gradMain} strokeLinejoin="round" />
            <polygon points="150,76 162,26 116,56" fill={gradMain} strokeLinejoin="round" />
            <polygon points="54,68 45,35 77,56" fill={corSecundaria} opacity="0.78" />
            <polygon points="146,68 155,35 123,56" fill={corSecundaria} opacity="0.78" />
            {/* Corpinho sentado fofo */}
            <ellipse cx="100" cy="144" rx="36" ry="26" fill={gradMain} />
            <ellipse cx="100" cy="147" rx="22" ry="18" fill="#ffffff" opacity="0.92" />
            {/* Cabecinha larga fofinha */}
            <ellipse cx="100" cy="98" rx="55" ry="46" fill={gradMain} />
            {/* Bochechas brancas recortadas estilo raposinha kawaii */}
            <path
              d="M 46 102 Q 72 98 100 116 Q 128 98 154 102 Q 146 140 100 142 Q 54 140 46 102 Z"
              fill="#ffffff"
              opacity="0.95"
            />
            {/* Patinhas dianteiras */}
            <ellipse cx="84" cy="166" rx="8.5" ry="5.5" fill="#1e1b4b" opacity="0.8" />
            <ellipse cx="116" cy="166" rx="8.5" ry="5.5" fill="#1e1b4b" opacity="0.8" />
          </g>
        )

      case 'robozinho':
        return (
          <g>
            {/* Bracinhos flutuantes estilo Eve/Astro */}
            <ellipse
              cx="38"
              cy="122"
              rx="9"
              ry="19"
              transform="rotate(15 38 122)"
              fill="#f8fafc"
              stroke={corPrincipal}
              strokeWidth="3"
            />
            <ellipse
              cx="162"
              cy="122"
              rx="9"
              ry="19"
              transform="rotate(-15 162 122)"
              fill="#f8fafc"
              stroke={corPrincipal}
              strokeWidth="3"
            />
            {/* Cápsula inferior do corpo */}
            <rect
              x="64"
              y="128"
              width="72"
              height="38"
              rx="20"
              fill="#f8fafc"
              stroke={corPrincipal}
              strokeWidth="3.5"
            />
            {/* Núcleo energético luminoso no peito */}
            <circle cx="100" cy="147" r="8" fill={gradSec} />
            <circle cx="100" cy="147" r="4" fill="#ffffff" opacity="0.85" />
            {/* Cabeça arredondada futurista */}
            <rect
              x="44"
              y="50"
              width="112"
              height="86"
              rx="42"
              fill="#ffffff"
              stroke={corPrincipal}
              strokeWidth="4"
            />
            {/* Orelhas cápsula laterais */}
            <rect x="35" y="82" width="10" height="26" rx="5" fill={gradSec} />
            <rect x="155" y="82" width="10" height="26" rx="5" fill={gradSec} />
            {/* Visor escuro brilhante onde aparecem olhos e boca LED */}
            <rect
              x="54"
              y="66"
              width="92"
              height="58"
              rx="28"
              fill="#0f172a"
              stroke={corSecundaria}
              strokeWidth="2.2"
            />
            {/* Reflexo de vidro no visor */}
            <path
              d="M 66 73 Q 95 69 125 74"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2.5"
              strokeLinecap="round"
              opacity="0.25"
            />
          </g>
        )

      case 'gatinho':
        return (
          <g>
            {/* Rabinho curvado elegante */}
            <path
              d="M 136 154 Q 174 148 166 114"
              fill="none"
              stroke={corPrincipal}
              strokeWidth="11"
              strokeLinecap="round"
            />
            {/* Orelhinhas de gatinho com interior rosado */}
            <polygon points="52,76 46,32 86,56" fill={gradMain} />
            <polygon points="148,76 154,32 114,56" fill={gradMain} />
            <polygon points="56,69 52,41 80,57" fill="#fda4af" />
            <polygon points="144,69 148,41 120,57" fill="#fda4af" />
            {/* Corpinho fofo */}
            <ellipse cx="100" cy="143" rx="38" ry="26" fill={gradMain} />
            <ellipse cx="100" cy="145" rx="22" ry="16" fill="#ffffff" opacity="0.88" />
            {/* Cabeça redondinha */}
            <ellipse cx="100" cy="99" rx="52" ry="45" fill={gradMain} />
            {/* Listrinhas fofas na testa */}
            <path
              d="M 100 57 L 100 68 M 91 59 L 93 67 M 109 59 L 107 67"
              stroke={corSecundaria}
              strokeWidth="3.2"
              strokeLinecap="round"
              opacity="0.7"
            />
            {/* Bigodinhos delicados */}
            <path
              d="M 36 99 L 55 102 M 35 108 L 55 108 M 164 99 L 145 102 M 165 108 L 145 108"
              stroke="#475569"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.75"
            />
            {/* Patinhas */}
            <ellipse cx="83" cy="166" rx="9" ry="5.5" fill="#ffffff" />
            <ellipse cx="117" cy="166" rx="9" ry="5.5" fill="#ffffff" />
          </g>
        )

      case 'fantasminha':
        return (
          <g>
            {/* Aura luminosa suave atrás */}
            <circle cx="100" cy="104" r="60" fill={corSecundaria} opacity="0.16" />
            {/* Corpo espírito guardião flutuante com ondinhas na base */}
            <path
              d="M 50 100 C 50 58, 150 58, 150 100 L 150 152 Q 138 166 125 152 Q 112 139 100 154 Q 88 139 75 152 Q 62 166 50 152 Z"
              fill={gradMain}
              opacity="0.95"
            />
            {/* Brilho interno translúcido */}
            <ellipse cx="85" cy="72" rx="18" ry="8" fill="#ffffff" opacity="0.38" transform="rotate(-15 85 72)" />
            {/* Bracinhos fofinhos acolhedores */}
            <ellipse
              cx="45"
              cy="115"
              rx="11"
              ry="7.5"
              transform="rotate(-20 45 115)"
              fill={corPrincipal}
            />
            <ellipse
              cx="155"
              cy="115"
              rx="11"
              ry="7.5"
              transform="rotate(20 155 115)"
              fill={corPrincipal}
            />
          </g>
        )

      case 'orbe_magico':
      default:
        return (
          <g>
            {/* Anel orbital traseiro */}
            <g className={styles.orbitRing}>
              <ellipse
                cx="100"
                cy="106"
                rx="72"
                ry="22"
                fill="none"
                stroke={corSecundaria}
                strokeWidth="3.5"
                strokeDasharray="8 5"
                opacity="0.7"
              />
              <circle cx="31" cy="101" r="5" fill={corSecundaria} />
              <circle cx="169" cy="111" r="4" fill="#fde047" />
            </g>
            {/* Cristal / Orbe Vivo */}
            <circle cx="100" cy="104" r="52" fill={gradMain} />
            <circle
              cx="100"
              cy="104"
              r="48"
              fill="none"
              stroke="#ffffff"
              strokeWidth="2"
              opacity="0.35"
            />
            {/* Reflexo especular de cristal */}
            <ellipse
              cx="80"
              cy="72"
              rx="18"
              ry="9"
              transform="rotate(-24 80 72)"
              fill="#ffffff"
              opacity="0.45"
            />
          </g>
        )
    }
  }

  const renderAccessory = () => {
    switch (acessorio) {
      case 'oculos_nerd':
        return (
          <g>
            <circle
              cx="76"
              cy="95"
              r="18"
              fill="#ffffff"
              fillOpacity="0.16"
              stroke="#1e293b"
              strokeWidth="3.6"
            />
            <circle
              cx="124"
              cy="95"
              r="18"
              fill="#ffffff"
              fillOpacity="0.16"
              stroke="#1e293b"
              strokeWidth="3.6"
            />
            <path
              d="M 94 95 Q 100 90 106 95"
              fill="none"
              stroke="#1e293b"
              strokeWidth="3.6"
            />
            <line x1="50" y1="92" x2="58" y2="94" stroke="#1e293b" strokeWidth="3.2" />
            <line x1="142" y1="94" x2="150" y2="92" stroke="#1e293b" strokeWidth="3.2" />
          </g>
        )

      case 'fones_ouvido':
        return (
          <g>
            <path
              d="M 44 96 C 44 40, 156 40, 156 96"
              fill="none"
              stroke={corSecundaria}
              strokeWidth="7"
              strokeLinecap="round"
            />
            <rect x="33" y="82" width="16" height="32" rx="8" fill={corSecundaria} />
            <rect x="151" y="82" width="16" height="32" rx="8" fill={corSecundaria} />
            <circle cx="41" cy="98" r="4" fill="#ffffff" opacity="0.8" />
            <circle cx="159" cy="98" r="4" fill="#ffffff" opacity="0.8" />
          </g>
        )

      case 'coroa':
        return (
          <g>
            <polygon
              points="74,54 79,30 92,43 100,24 108,43 121,30 126,54"
              fill="#fbbf24"
              stroke="#d97706"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="100" cy="44" r="3" fill="#ec4899" />
            <circle cx="84" cy="46" r="2.3" fill="#3b82f6" />
            <circle cx="116" cy="46" r="2.3" fill="#10b981" />
          </g>
        )

      case 'chapeu_mago':
        return (
          <g>
            <ellipse cx="100" cy="54" rx="44" ry="10" fill="#312e81" />
            <path
              d="M 70 53 L 103 10 L 130 53 Z"
              fill="#4338ca"
              stroke="#312e81"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M 73 49 Q 100 54 127 49" fill="none" stroke="#fbbf24" strokeWidth="4.5" />
            <polygon
              points="101,24 103,29 108,29 104,32 105,37 101,34 97,37 98,32 94,29 99,29"
              fill="#fde047"
            />
          </g>
        )

      case 'lacinho':
        return (
          <g transform="translate(124, 52) rotate(14)">
            <path d="M 0 0 L -16 -10 L -16 10 Z" fill="#f43f5e" />
            <path d="M 0 0 L 16 -10 L 16 10 Z" fill="#f43f5e" />
            <circle cx="0" cy="0" r="5.5" fill="#fb7185" stroke="#e11d48" strokeWidth="1.5" />
          </g>
        )

      case 'antena_luminosa':
        return (
          <g>
            <path
              d="M 100 52 Q 100 32 110 24"
              fill="none"
              stroke={corSecundaria}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle
              cx="112"
              cy="22"
              r="9"
              fill={corSecundaria}
              opacity="0.35"
              className={styles.antennaGlow}
            />
            <circle cx="112" cy="22" r="5.5" fill="#fde047" className={styles.antennaGlow} />
          </g>
        )

      case 'nenhum':
      default:
        return null
    }
  }

  return (
    <div
      className={`${styles.avatarWrapper} ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      aria-label={`Mascote Muse (${especie} - ${state})`}
    >
      <svg viewBox="0 0 200 200" className={styles.avatarSvg}>
        <defs>
          <linearGradient id={`gradMain_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={corPrincipal} />
            <stop offset="100%" stopColor={corSecundaria} stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id={`gradSec_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={corSecundaria} />
            <stop offset="100%" stopColor={corPrincipal} />
          </linearGradient>
          <radialGradient id={`halo_${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={corPrincipal} stopOpacity="0.55" />
            <stop offset="100%" stopColor={corSecundaria} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Efeito de Estado: Halo luminoso pulsante quando falando */}
        {state === 'speaking' && (
          <circle
            cx="100"
            cy="104"
            r="84"
            fill={`url(#halo_${uid})`}
            className={styles.speakingHalo}
          />
        )}

        {/* Efeito de Estado: Ondas sonoras circulares quando ouvindo */}
        {state === 'listening' && (
          <g>
            <circle
              cx="100"
              cy="104"
              r="66"
              fill="none"
              stroke={corPrincipal}
              strokeWidth="2.5"
              className={styles.listeningRing1}
            />
            <circle
              cx="100"
              cy="104"
              r="66"
              fill="none"
              stroke={corSecundaria}
              strokeWidth="2.5"
              className={styles.listeningRing2}
            />
            <circle
              cx="100"
              cy="104"
              r="66"
              fill="none"
              stroke={corPrincipal}
              strokeWidth="2"
              className={styles.listeningRing3}
            />
          </g>
        )}

        {/* Sombra suave no chão */}
        <ellipse cx="100" cy="180" rx="42" ry="7" fill="#0f172a" opacity="0.12" />

        {/* Grupo Corporal Animado */}
        <g className={bodyStateClass}>
          {renderSpeciesBody()}

          {/* Bochechas rosadas fofas */}
          <ellipse
            cx="59"
            cy="107"
            rx="8.5"
            ry="5"
            fill={cheekColor}
            opacity={state === 'celebrating' || expressaoPadrao === 'animado' ? 0.55 : 0.36}
          />
          <ellipse
            cx="141"
            cy="107"
            rx="8.5"
            ry="5"
            fill={cheekColor}
            opacity={state === 'celebrating' || expressaoPadrao === 'animado' ? 0.55 : 0.36}
          />

          {/* Olhinhos expressivos */}
          <g className={eyesStateClass}>{renderEyes()}</g>

          {/* Boquinha / Biquinho */}
          {renderMouth()}

          {/* Acessório personalizado */}
          {renderAccessory()}
        </g>

        {/* Efeito de Estado: Bolhinhas e estrelinha de pensamento */}
        {state === 'thinking' && (
          <g>
            <circle
              cx="150"
              cy="52"
              r="4.5"
              fill={corSecundaria}
              className={styles.thoughtBubble1}
            />
            <circle
              cx="162"
              cy="38"
              r="7"
              fill={corPrincipal}
              className={styles.thoughtBubble2}
            />
            <g className={styles.thoughtBubble3}>
              <circle cx="176" cy="21" r="11" fill="#ffffff" stroke={corPrincipal} strokeWidth="2" />
              <text
                x="176"
                y="25"
                textAnchor="middle"
                fontSize="12"
                fontWeight="700"
                fill={corPrincipal}
              >
                ✦
              </text>
            </g>
          </g>
        )}

        {/* Efeito de Estado: Brilhos de comemoração */}
        {state === 'celebrating' && (
          <g>
            <polygon
              points="30,36 33,44 41,47 33,50 30,58 27,50 19,47 27,44"
              fill="#fbbf24"
              className={styles.sparkle1}
            />
            <polygon
              points="170,34 173,41 180,44 173,47 170,54 167,47 160,44 167,41"
              fill="#f43f5e"
              className={styles.sparkle2}
            />
            <polygon
              points="166,144 168,150 174,152 168,154 166,160 164,154 158,152 164,150"
              fill="#38bdf8"
              className={styles.sparkle3}
            />
          </g>
        )}
      </svg>
    </div>
  )
}
