import { useEffect, useMemo, useState } from 'react'
import { COMPLEXES } from './data/complexes.js'
import { yearsToBuy, maxLoan, extraCosts, formatWon, formatEok } from './lib/calc.js'
import { verdict, label, lifetimes } from './lib/funny.js'
import { makeShareImage, SHARE_W, SHARE_H } from './lib/shareCard.js'
import { shareKakao, preloadKakao, SITE } from './lib/kakao.js'
import Emoji from './Emoji.jsx'

const MAN = 1e4
const GROWTH = 0.03
const COFFEE_MONTHLY = 4500 * 30

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem('reality-inputs')) ?? {}
  } catch {
    return {}
  }
}

export default function FunMode({ onSerious }) {
  const saved = useMemo(loadSaved, [])
  const [step, setStep] = useState('pick') // pick → money → result
  const [query, setQuery] = useState('')
  const [complex, setComplex] = useState(null)
  const [type, setType] = useState(null)
  const [custom, setCustom] = useState({ name: '', priceEok: '', exclusive: '84' })
  const [seedMan, setSeedMan] = useState(saved.seedMan ?? '')
  const [monthlyMan, setMonthlyMan] = useState(saved.monthlyMan ?? '')

  useEffect(() => {
    localStorage.setItem('reality-inputs', JSON.stringify({ seedMan, monthlyMan }))
  }, [seedMan, monthlyMan])

  const target = useMemo(() => {
    if (complex === 'custom') {
      const price = Number(custom.priceEok) * 1e8
      if (!price) return null
      return {
        name: custom.name.trim() || '내가 찍어둔 그 집',
        typeLabel: `전용 ${custom.exclusive}㎡`,
        price,
        exclusive: Number(custom.exclusive) || 84,
        regulated: true,
        custom: true,
      }
    }
    if (!complex || !type) return null
    return {
      name: complex.name,
      area: complex.area,
      typeLabel: `${type.pyeong} (전용 ${type.exclusive}㎡)`,
      price: type.price,
      exclusive: type.exclusive,
      regulated: complex.regulated ?? true,
      kind: complex.kind,
      date: type.date,
      uncertain: type.uncertain,
      floor: type.floor,
      source: type.source,
    }
  }, [complex, type, custom])

  const filtered = COMPLEXES.filter((c) => !query.trim() || (c.name + c.area).includes(query.trim()))

  function reset() {
    setStep('pick')
    setComplex(null)
    setType(null)
    window.scrollTo(0, 0)
  }

  return (
    <>

      {step === 'pick' && (
        <section className="card">
          <h2>어떤 집이 탐나세요?</h2>
          <input className="search" placeholder="아파트 이름이나 동네 검색" value={query} onChange={(e) => setQuery(e.target.value)} />

          <ul className="complex-list">
            {filtered.map((c) => (
              <li key={c.name}>
                <button
                  className={`complex ${complex === c ? 'on' : ''}`}
                  onClick={() => {
                    setComplex(c)
                    setType(c.types.length === 1 ? c.types[0] : null)
                  }}
                >
                  <strong>{c.name}</strong>
                  <span>{c.area}</span>
                </button>
                {complex === c && (
                  <div className="types">
                    {c.types.map((t) => (
                      <button key={t.pyeong + t.exclusive} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>
                        {t.pyeong}
                        <small>{formatEok(t.price)}</small>
                      </button>
                    ))}
                  </div>
                )}
              </li>
            ))}
            <li>
              <button className={`complex ${complex === 'custom' ? 'on' : ''}`} onClick={() => setComplex('custom')}>
                <strong><Emoji e="✍️" /> 직접 입력</strong>
                <span>목록에 없는 집</span>
              </button>
              {complex === 'custom' && (
                <div className="custom">
                  <label>
                    이름
                    <input value={custom.name} placeholder="예: 우리 동네 대장 아파트" onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
                  </label>
                  <label>
                    집값
                    <span className="unit-input">
                      <input inputMode="decimal" value={custom.priceEok} placeholder="15" onChange={(e) => setCustom({ ...custom, priceEok: e.target.value.replace(/[^\d.]/g, '') })} />
                      억 원
                    </span>
                  </label>
                  <label>
                    전용면적
                    <span className="unit-input">
                      <input inputMode="numeric" value={custom.exclusive} onChange={(e) => setCustom({ ...custom, exclusive: e.target.value.replace(/\D/g, '') })} />㎡
                    </span>
                  </label>
                  <p className="hint">수도권·규제지역 기준으로 계산해요.</p>
                </div>
              )}
            </li>
          </ul>

          {/* 목록이 길어도 스크롤 없이 누를 수 있게 화면 아래에 붙여 둔다 */}
          <div className="sticky-cta">
            <button className="primary" disabled={!target} onClick={() => setStep('money')}>
              {target ? `${target.name} ${formatEok(target.price)} 도전하기` : '집을 골라주세요'}
            </button>
          </div>
        </section>
      )}

      {step === 'money' && target && (
        <section className="card">
          <h2>내 지갑 사정은요?</h2>
          <p className="target-line">
            <Emoji e="🎯" /> {target.name} · {target.typeLabel} · <b>{formatEok(target.price)}</b>
          </p>
          <label className="field">
            지금 모아둔 돈
            <span className="unit-input big">
              <input inputMode="numeric" value={seedMan} placeholder="3000" onChange={(e) => setSeedMan(e.target.value.replace(/\D/g, ''))} />만 원
            </span>
            {seedMan && <small>{formatWon(Number(seedMan) * MAN)}</small>}
          </label>
          <label className="field">
            한 달에 모으는 돈
            <span className="unit-input big">
              <input inputMode="numeric" value={monthlyMan} placeholder="100" onChange={(e) => setMonthlyMan(e.target.value.replace(/\D/g, ''))} />만 원
            </span>
          </label>
          <div className="quick">
            {[50, 100, 200, 300].map((v) => (
              <button key={v} className="chip" onClick={() => setMonthlyMan(String(v))}>
                {v}만
              </button>
            ))}
          </div>
          <div className="row">
            <button className="ghost" onClick={() => setStep('pick')}>
              ← 집 다시 고르기
            </button>
            <button
              className="primary"
              disabled={seedMan === '' || monthlyMan === ''}
              onClick={() => {
                setStep('result')
                window.scrollTo(0, 0)
              }}
            >
              결과 보기 <Emoji e="😬" />
            </button>
          </div>
        </section>
      )}

      {step === 'result' && target && (
        <Result target={target} seed={Number(seedMan) * MAN} monthly={Number(monthlyMan) * MAN} onBack={() => setStep('money')} onReset={reset} onSerious={onSerious} />
      )}

    </>
  )
}

function Result({ target, seed, monthly, onBack, onReset, onSerious }) {
  const base = { price: target.price, seed, monthlySaving: monthly, exclusiveM2: target.exclusive, kind: target.kind, regulated: target.regulated }
  const cash = yearsToBuy({ ...base, useLoan: false })
  const loan = yearsToBuy({ ...base, useLoan: true })
  // 기준은 대출 없이 현금으로만 모을 때. 집값 상승·커피도 같은 기준으로 비교
  const rising = yearsToBuy({ ...base, useLoan: false, growth: GROWTH })
  const coffee = yearsToBuy({ ...base, monthlySaving: monthly + COFFEE_MONTHLY, useLoan: false })
  const v = verdict(cash)
  const life = lifetimes(cash)
  const costs = extraCosts(target.price, target.exclusive, target.kind)
  const loanAmount = maxLoan(target.price, target.regulated)
  const [sharing, setSharing] = useState('')

  useEffect(preloadKakao, [])
  const shareText = `${target.name}, 현금으로 모으면 나는 ${label(cash)} 걸린대요 🫠`

  // kakao: 그림 + 결과 + [나도 계산해보기] 버튼 / link: 결과 한 줄 + 사이트 링크 (카톡 말고 다른 앱) / save: 그림 저장
  async function share(mode) {
    setSharing(mode === 'link' ? '' : '만드는 중…')
    try {
      if (mode === 'link') {
        if (navigator.share) {
          await navigator.share({ title: '영끌판독기', text: shareText, url: SITE })
        } else {
          await navigator.clipboard.writeText(`${shareText}\n${SITE}`)
          setSharing('링크를 복사했어요. 붙여넣기 하면 돼요')
          return
        }
        setSharing('')
        return
      }
      const blob = await makeShareImage({ target, verdict: v, loanLabel: label(loan), cashLabel: label(cash), risingLabel: label(rising), seed, monthly })
      const file = new File([blob], '저집사려면몇년.png', { type: 'image/png' })
      if (mode === 'kakao') {
        await shareKakao({ file, width: SHARE_W, height: SHARE_H, title: shareText, description: '저 집 사려면 나는 몇 년 걸릴까? · 영끌판독기' })
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = file.name
        a.click()
        URL.revokeObjectURL(a.href)
      }
      setSharing('')
    } catch (e) {
      if (e?.name === 'AbortError') return setSharing('')
      setSharing(mode === 'kakao' ? '카카오톡 공유를 열지 못했어요' : mode === 'link' ? '공유하지 못했어요' : '이미지를 만들지 못했어요')
    }
  }

  return (
    <section className="card result">
      <p className="target-line">
        <Emoji e="🎯" /> {target.name} · {target.typeLabel}
      </p>
      <div className="big-verdict">
        <div className="emoji"><Emoji e={v.emoji} /></div>
        <p className={`years${v.title.length > 8 ? ' long' : ''}`}>{v.title}</p>
        <p className="line">{v.line}</p>
        {life && <p className="line">{life}</p>}
      </div>

      <ul className="scenarios">
        <li className="main">
          <span><Emoji e="💵" /> 대출 없이 현금으로만</span>
          <b>{label(cash)}</b>
        </li>
        <li>
          <span><Emoji e="🏦" /> 대출 최대로 끼면</span>
          <b>{label(loan)}</b>
        </li>
        <li>
          <span><Emoji e="📈" /> 그런데 집값이 매년 3% 오르면</span>
          <b>{label(rising)}</b>
        </li>
        <li>
          <span><Emoji e="☕" /> 매일 커피 한 잔 끊으면 (월 +13.5만)</span>
          <b>{label(coffee)}</b>
        </li>
      </ul>

      <details className="breakdown">
        <summary>어떻게 계산했어요?</summary>
        <table>
          <tbody>
            <tr>
              <th>집값</th>
              <td>{formatWon(target.price)}</td>
            </tr>
            <tr>
              <th>세금 (취득세 등{target.kind === 'officetel' ? ', 오피스텔 4.6%' : ''})</th>
              <td>+ {formatWon(costs.tax)}</td>
            </tr>
            <tr>
              <th>중개보수</th>
              <td>+ {formatWon(costs.brokerage)}</td>
            </tr>
            <tr>
              <th>등기·이사 등</th>
              <td>+ {formatWon(costs.etc)}</td>
            </tr>
            <tr>
              <th>지금 모아둔 돈</th>
              <td>− {formatWon(seed)}</td>
            </tr>
            <tr className="sum">
              <th>현금으로 더 모아야 할 돈</th>
              <td>{formatWon(Math.max(0, target.price + costs.total - seed))}</td>
            </tr>
            <tr>
              <th>은행 대출 최대로 끼면</th>
              <td>− {formatWon(loanAmount)}</td>
            </tr>
            <tr className="sum">
              <th>대출 끼고 더 모아야 할 돈</th>
              <td>{formatWon(Math.max(0, target.price + costs.total - loanAmount - seed))}</td>
            </tr>
          </tbody>
        </table>
        <p className="hint">
          {target.price > 25e8
            ? '25억 넘는 집은 대출이 최대 2억까지만 나와요. 대출 끼나 안 끼나 별 차이가 없는 이유예요.'
            : target.price > 15e8
              ? '15억~25억 집은 대출이 최대 4억까지만 나와요.'
              : '15억 이하 집은 집값의 40%, 최대 6억까지 대출이 나와요.'}{' '}
          서울 규제지역 기준이고, 소득 심사(DSR)는 통과했다고 가정했어요.
        </p>
        {target.date && (
          <p className="hint">
            집값: {target.date} 실거래{target.floor ? ` (${target.floor}층)` : ''}
            {target.uncertain ? ' · 날짜·층이 불명확하거나 다른 거래와 차이가 큰 값이에요' : ''}
            {target.source && (
              <>
                {' · '}
                <a href={target.source} target="_blank" rel="noreferrer">
                  출처
                </a>
              </>
            )}
          </p>
        )}
      </details>

      <div className="share">
        <button className="kakao" onClick={() => share('kakao')}>
          카카오톡으로 공유
        </button>
        <button className="ghost" onClick={() => share('link')}>
          링크 공유
        </button>
        <button className="ghost" onClick={() => share('save')}>
          이미지 저장
        </button>
        {sharing && <p className="hint">{sharing}</p>}
      </div>

      <div className="row">
        <button className="ghost" onClick={onBack}>
          ← 금액 바꾸기
        </button>
        <button className="ghost" onClick={onReset}>
          다른 집 해보기
        </button>
      </div>

      <div className="serious">
        <p>
          현타 왔다면…
          <br />
          그럼 나는 지금 얼마짜리 집을 살 수 있을까?
        </p>
        <button className="primary" onClick={onSerious}>
          진지 모드로 계산하기 →
        </button>
      </div>
    </section>
  )
}
