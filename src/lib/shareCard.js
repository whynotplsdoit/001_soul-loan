import { formatEok, formatWon } from './calc.js'
import { emojiSrc } from '../Emoji.jsx'

export const SHARE_W = 1080
const W = SHARE_W
export const SHARE_H = 1350
const H = SHARE_H
const FONT = `'Pretendard Variable', 'Pretendard', system-ui, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`

/** 결과를 공유용 PNG 한 장으로 그린다 */
export async function makeShareImage({ target, verdict, loanLabel, cashLabel, risingLabel, seed, monthly }) {
  // 웹폰트가 아직 안 받아졌으면 캔버스에 기본 글꼴로 그려지므로 먼저 받아둔다
  await Promise.all(['400', '500', '700', '800', '900'].map((w) => document.fonts?.load(`${w} 40px 'Pretendard Variable'`, '가'))).catch(() => {})
  // 이모지도 폰마다 다르게 그려지지 않게 화면과 같은 이미지로 그린다
  const [face, ...rowIcons] = await Promise.all([verdict.emoji, '🏦', '📈', '👛'].map(loadEmoji))
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')

  g.fillStyle = '#1f2a44'
  g.fillRect(0, 0, W, H)

  g.textAlign = 'center'
  g.fillStyle = '#ffd34d'
  g.font = `700 40px ${FONT}`
  g.fillText('저 집 사려면 몇 년?', W / 2, 110)

  g.fillStyle = '#ffffff'
  g.font = `800 64px ${FONT}`
  fitText(g, target.name, W / 2, 230, W - 120)
  g.font = `500 36px ${FONT}`
  g.fillStyle = '#c9d2e6'
  g.fillText(`${target.typeLabel} · ${formatEok(target.price)}`, W / 2, 295)

  if (face) g.drawImage(face, W / 2 - 80, 350, 160, 160)

  g.fillStyle = '#c9d2e6'
  g.font = `500 38px ${FONT}`
  g.fillText('대출 없이 현금으로만 모으면', W / 2, 600)
  g.fillStyle = '#ffd34d'
  g.font = `900 120px ${FONT}`
  fitText(g, cashLabel, W / 2, 735, W - 120)

  g.fillStyle = '#ffffff'
  g.font = `500 36px ${FONT}`
  wrap(g, verdict.line, W / 2, 820, W - 160, 50)

  // 아래 상자
  g.fillStyle = 'rgba(255,255,255,0.08)'
  roundRect(g, 80, 960, W - 160, 240, 28)
  g.fill()
  g.textAlign = 'left'
  g.font = `500 34px ${FONT}`
  const rows = [
    ['대출 최대로 끼면', loanLabel],
    ['집값 매년 3% 오르면', risingLabel],
    ['모아둔 돈 / 월 저축', `${formatWon(seed)} / ${formatWon(monthly)}`],
  ]
  rows.forEach(([k, v], i) => {
    const y = 1025 + i * 68
    if (rowIcons[i]) g.drawImage(rowIcons[i], 120, y - 34, 42, 42)
    g.fillStyle = '#c9d2e6'
    g.fillText(k, 176, y)
    g.textAlign = 'right'
    g.fillStyle = '#ffffff'
    g.fillText(v, W - 120, y)
    g.textAlign = 'left'
  })

  g.textAlign = 'center'
  g.fillStyle = '#8692ad'
  g.font = `400 28px ${FONT}`
  g.fillText(`${location.host} · 실거래가 기준, 재미로 보는 계산`, W / 2, 1290)

  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'))
}

function fitText(g, text, x, y, maxWidth) {
  const m = g.font.match(/(\d+)px/)
  let size = Number(m[1])
  while (g.measureText(text).width > maxWidth && size > 20) {
    size -= 4
    g.font = g.font.replace(/\d+px/, `${size}px`)
  }
  g.fillText(text, x, y)
}

function loadEmoji(e) {
  const src = emojiSrc(e)
  if (!src) return null
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function wrap(g, text, x, y, maxWidth, lineHeight) {
  let line = ''
  for (const ch of text) {
    if (ch === '\n') {
      g.fillText(line, x, y)
      line = ''
      y += lineHeight
    } else if (g.measureText(line + ch).width > maxWidth && line) {
      g.fillText(line, x, y)
      line = ch
      y += lineHeight
    } else line += ch
  }
  if (line) g.fillText(line, x, y)
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}
