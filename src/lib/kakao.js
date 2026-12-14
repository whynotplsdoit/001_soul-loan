// 카카오톡 공유: 결과 그림 + 한 줄 결과 + [나도 계산해보기] 버튼을 한 메시지로 보낸다.
// 카카오 앱: developers.kakao.com → WHYNOT (굿즈레이더 지도와 같은 앱)
//  - JavaScript 키는 원래 웹페이지에 그대로 들어가는 공개용 키다. 등록한 도메인에서만 동작한다.
//  - 플랫폼 → Web 사이트 도메인에 https://soul-loan.vercel.app, http://localhost:5173 등록 필요
const JS_KEY = '853e23305c748b6d5197ae4371d0c575'
const SDK = 'https://t1.kakaocdn.net/kakao_js_sdk/2.8.5/kakao.min.js'
export const SITE = 'https://soul-loan.vercel.app'

let loading = null
function loadKakao() {
  if (window.Kakao) return Promise.resolve(window.Kakao)
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SDK
    s.crossOrigin = 'anonymous'
    s.onload = () => resolve(window.Kakao)
    s.onerror = () => {
      loading = null
      reject(new Error('카카오 SDK를 불러오지 못했어요'))
    }
    document.head.appendChild(s)
  })
  return loading
}

// 화면이 뜰 때 미리 불러두면 버튼을 눌렀을 때 빨리 열린다
export function preloadKakao() {
  loadKakao().catch(() => {})
}

export async function shareKakao({ file, width, height, title, description }) {
  const Kakao = await loadKakao()
  if (!Kakao.isInitialized()) Kakao.init(JS_KEY)
  // 그림은 카카오 서버에 올려서 주소를 받아야 메시지에 넣을 수 있다
  const res = await Kakao.Share.uploadImage({ file: [file] })
  const imageUrl = res.infos.original.url
  const link = { mobileWebUrl: SITE, webUrl: SITE }
  Kakao.Share.sendDefault({
    objectType: 'feed',
    content: { title, description, imageUrl, imageWidth: width, imageHeight: height, link },
    buttons: [{ title: '나도 계산해보기', link }],
  })
}
