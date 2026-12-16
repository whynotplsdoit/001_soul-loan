// 대출 규정 변경 감시 → 슬랙 알림
// 숫자를 자동으로 고치지는 않는다. "바뀐 것 같다"고 알려주면 사람이 확인하고 src/data/rules.js 를 고친다.
//
// 보는 곳
//  1) 금융위원회 보도자료 — 제목에 대출 관련 단어가 있는 새 글
//  2) 정책브리핑 보도자료(국토부 등 전 부처) — 같은 기준
//  3) PAGES 에 넣은 안내 페이지 — 내용이 바뀌었는지 (지금은 없음, 아래 설명)
//
// 실행: SLACK_WEBHOOK_URL=... node scripts/watch-rules.mjs
//  - 이전 기록은 .watch-state/state.json (GitHub Actions 캐시로 이어받음)
//  - 기록이 없으면(첫 실행) 지금 상태만 저장하고 "감시 시작" 알림만 보낸다
//  - 새 발표가 없는 날도 "확인 완료" 를 보낸다. 슬랙이 안 온 날 = 감시가 안 돈 날
//  - DRY_RUN=1 이면 슬랙 대신 화면에 출력
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const STATE_FILE = '.watch-state/state.json'
const UA = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
}

// 제목에 이 중 하나라도 있으면 알림
const KEYWORDS = ['대출', '주택담보', '주담대', 'DSR', 'LTV', '디딤돌', '보금자리', '가계부채', '주택시장', '규제지역', '조정대상', '투기과열', '생애최초', '신생아 특례']
// 검색창에 넣어볼 단어 (목록 첫 페이지만 보면 하루에 글이 많은 날 놓칠 수 있어서 검색으로 본다)
const SEARCH_WORDS = ['대출', '주택', 'DSR', '가계부채', '디딤돌', '보금자리']

// 내용이 바뀌었는지 볼 안내 페이지.
// 주택도시기금(nhuf.molit.go.kr) 디딤돌 안내는 해외 서버(GitHub Actions) 접속을 막아서(HTTP 406, 2026-12-14) 뺐다.
// 디딤돌 조건이 바뀌면 국토부 보도자료가 정책브리핑에 올라오므로 위 목록 감시로 잡힌다.
const PAGES = []

const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&middot;/g, '·')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

const relevant = (title) => KEYWORDS.some((k) => title.toUpperCase().includes(k.toUpperCase()))

async function get(url) {
  let last
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (e) {
      last = e
      await new Promise((r) => setTimeout(r, 5000 * (i + 1)))
    }
  }
  throw last
}

// 금융위원회 보도자료 (제목 검색)
async function fsc() {
  const items = new Map()
  for (const w of SEARCH_WORDS) {
    const html = await get(`https://www.fsc.go.kr/no010101?srchKey=sj&srchText=${encodeURIComponent(w)}`)
    const re = /<a href="\/no010101\/(\d+)\?[^"]*" title="([^"]*)"[\s\S]*?class="day">([^<]*)/g
    let m
    while ((m = re.exec(html))) {
      items.set(`fsc:${m[1]}`, { title: decode(m[2]), date: m[3].trim(), url: `https://www.fsc.go.kr/no010101/${m[1]}` })
    }
  }
  if (!items.size) throw new Error('목록을 하나도 못 읽음 (사이트 구조가 바뀌었을 수 있음)')
  return items
}

// 정책브리핑 보도자료 (본문까지 검색돼서 제목으로 한 번 더 거른다)
async function koreaKr() {
  const items = new Map()
  let seen = 0
  for (const w of SEARCH_WORDS) {
    const html = await get(`https://www.korea.kr/briefing/pressReleaseList.do?srchWord=${encodeURIComponent(w)}`)
    const re = /pressReleaseView\.do\?newsId=(\d+)[^"]*">\s*<span class="text">\s*<strong>([\s\S]*?)<\/strong>/g
    let m
    while ((m = re.exec(html))) {
      seen++
      items.set(`korea:${m[1]}`, { title: decode(m[2]), url: `https://www.korea.kr/briefing/pressReleaseView.do?newsId=${m[1]}` })
    }
  }
  if (!seen) throw new Error('목록을 하나도 못 읽음 (사이트 구조가 바뀌었을 수 있음)')
  return items
}

const pageText = (html) =>
  decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' '))

async function pageHash(url) {
  return createHash('sha256').update(pageText(await get(url))).digest('hex')
}

async function slack(text) {
  const url = process.env.SLACK_WEBHOOK_URL
  if (process.env.DRY_RUN || !url) {
    console.log(`--- 슬랙${url ? '' : '(SLACK_WEBHOOK_URL 없음)'} ---\n${text}`)
    return
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      blocks: [
        { type: 'section', text: { type: 'mrkdwn', text } },
        {
          type: 'actions',
          elements: [{ type: 'button', text: { type: 'plain_text', text: '영끌판독기 열기' }, url: 'https://soul-loan.vercel.app' }],
        },
      ],
    }),
  })
  if (!res.ok) throw new Error(`슬랙 보내기 실패: ${res.status} ${await res.text()}`)
}

async function main() {
  let state = null
  try {
    state = JSON.parse(await readFile(STATE_FILE, 'utf8'))
  } catch {}
  const first = !state
  state ??= { seen: [], pages: {}, failing: {} }
  const seen = new Set(state.seen)
  // 감시 대상에서 뺀 곳의 실패 기록은 지운다
  const watched = new Set(['금융위원회 보도자료', '정책브리핑 보도자료', ...PAGES.map((p) => p.label)])
  for (const k of Object.keys(state.failing)) if (!watched.has(k)) delete state.failing[k]
  for (const u of Object.keys(state.pages)) if (!PAGES.some((p) => p.url === u)) delete state.pages[u]

  const fresh = [] // 새 발표
  const changed = [] // 바뀐 안내 페이지
  const failed = [] // 이번에 새로 못 읽게 된 곳
  const recovered = [] // 다시 읽히게 된 곳

  const sources = [
    ['금융위원회 보도자료', fsc],
    ['정책브리핑 보도자료', koreaKr],
  ]
  for (const [name, fn] of sources) {
    try {
      const items = await fn()
      for (const [id, it] of items) {
        if (seen.has(id)) continue
        seen.add(id)
        if (!first && relevant(it.title)) fresh.push({ ...it, from: name })
      }
      if (state.failing[name]) recovered.push(name)
      delete state.failing[name]
    } catch (e) {
      if (!state.failing[name]) failed.push(`${name}: ${e.message}`)
      state.failing[name] = String(e.message)
    }
  }

  for (const p of PAGES) {
    try {
      const h = await pageHash(p.url)
      if (state.pages[p.url] && state.pages[p.url] !== h) changed.push(p)
      state.pages[p.url] = h
      if (state.failing[p.label]) recovered.push(p.label)
      delete state.failing[p.label]
    } catch (e) {
      if (!state.failing[p.label]) failed.push(`${p.label}: ${e.message}`)
      state.failing[p.label] = String(e.message)
    }
  }

  const lines = []
  if (first) {
    lines.push('*[영끌판독기] 대출 규정 감시를 시작했어요*', `지금 올라와 있는 보도자료 ${seen.size}건을 기준으로 저장했어요. 매일 아침 확인해서 새 발표가 있으면 알려드려요.`)
  }
  if (fresh.length) {
    lines.push('*[영끌판독기] 대출 규정 관련 새 발표가 있어요*')
    for (const f of fresh) lines.push(`• <${f.url}|${f.title}>${f.date ? ` (${f.date})` : ''} — ${f.from}`)
  }
  if (changed.length) {
    lines.push('*[영끌판독기] 대출 안내 페이지 내용이 바뀌었어요*')
    for (const p of changed) lines.push(`• <${p.url}|${p.label}>`)
  }
  if (fresh.length || changed.length) {
    lines.push('', '계산기에 영향이 있으면 Claude에게 "규정 업데이트해"라고 해주세요. 고치기 전까지 계산기는 예전 기준 그대로예요.')
  }
  if (failed.length) {
    lines.push('*[영끌판독기] 규정 감시: 못 읽은 곳이 있어요*', ...failed.map((f) => `• ${f}`), '다시 읽히면 알려드려요.')
  }
  if (recovered.length) lines.push(`[영끌판독기] 규정 감시: 다시 읽혀요 — ${recovered.join(', ')}`)

  // 새 소식이 없어도 매일 보낸다 (안 오면 감시가 멈춘 것으로 알 수 있게)
  if (!first && !fresh.length && !changed.length) {
    const broken = Object.keys(state.failing)
    const read = sources.map(([name]) => name).filter((name) => !broken.includes(name))
    if (read.length) lines.unshift(`[영끌판독기] 오늘 규정 확인 완료: 새 발표 없음 (${read.join(', ')})`)
    if (broken.length && !failed.length) lines.push(`아직 못 읽는 곳: ${broken.join(', ')}`)
  }

  // 슬랙으로 보낸 내용도 실행 기록(Actions 로그)에 남긴다
  console.log(lines.join('\n'))
  if (!process.env.DRY_RUN) await slack(lines.join('\n'))

  state.seen = [...seen].slice(-3000)
  state.checkedAt = new Date().toISOString()
  await mkdir('.watch-state', { recursive: true })
  await writeFile(STATE_FILE, JSON.stringify(state, null, 1))
  console.log(`기록 ${state.seen.length}건, 새 발표 ${fresh.length}, 바뀐 페이지 ${changed.length}, 실패 ${Object.keys(state.failing).length}`)
  for (const [k, v] of Object.entries(state.failing)) console.log(`  못 읽는 중: ${k} (${v})`)
}

await main()
