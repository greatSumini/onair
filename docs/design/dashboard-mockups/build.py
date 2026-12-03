# 대시보드 정리 시안 — 현재(재현)·A·B·C를 같은 예시 데이터로 HTML로 만든다.
# 실행: python3 build.py  →  *.html 생성 후 shot.sh로 PNG 캡처
from pathlib import Path

HERE = Path(__file__).parent
HEAD = (HERE / "_head.html").read_text()

EPISODES = [
    ("EP07 · 로컬 LLM 실전 (김도윤)", "12월 3일", "방금 전", 0, "upcoming"),
    ("EP06 · 바이브코딩 회고 (이서연)", "11월 28일", "5일 전", 2, "done"),
    ("EP05 · 에이전트 팀 운영기", "11월 21일", "12일 전", 1, "done"),
    ("EP04 · 1인 SaaS 가격 정하기 (박준호)", "11월 14일", "19일 전", 3, "done"),
    ("EP03 · AI 커닝페이퍼 (조명근)", "11월 7일", "26일 전", 0, "upcoming"),
]
IDS = ["k3x9-p2ma", "q8wd-r41z", "m2vb-7ytc", "h6ne-0ksl", "t1fa-9cjq"]

BTN = "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium whitespace-nowrap"
BTN_SOFT = f"{BTN} border-white/[0.08] text-zinc-300"
BTN_MAIN = f"{BTN} border-white/[0.12] bg-white/[0.06] text-zinc-100 px-3"
PRIMARY = "inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F4F4F6] px-3.5 text-xs font-semibold text-[#09090B]"
KEBAB = '<button class="inline-flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/[0.06]">⋯</button>'
AVATAR = '<span class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500/30 text-xs font-semibold text-indigo-200">수</span>'


def usage(extra=""):
    return f'<span class="inline-flex h-7 items-center rounded-full border border-white/[0.09] bg-white/[0.04] px-2.5 font-mono text-[11px] text-zinc-300">이번 달 4/10회</span>{extra}'


def page(name, sub, right, body):
    html = HEAD.replace("__SUB__", sub).replace("__RIGHT__", right) + body + "</body></html>"
    (HERE / f"{name}.html").write_text(html)


def status(n):
    if n:
        return f'<span class="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300"><span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>녹화 {n}회</span>'
    return '<span class="inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-xs text-zinc-400">녹화 전</span>'


def menu_popup():
    items = ["캘린더에 추가", "게스트 링크 재발급", "회차 ID 복사"]
    li = "".join(f'<div class="rounded-md px-2.5 py-1.5 text-xs text-zinc-200 hover:bg-white/[0.06]">{t}</div>' for t in items)
    return f'<div class="absolute right-0 top-9 z-20 w-44 rounded-xl border border-white/[0.1] bg-[#1A1A20] p-1 shadow-2xl">{li}</div>'


# ───────────────────────── 현재 (재현)
def before():
    sub = '<span class="text-zinc-700">/</span><span class="text-[13px] text-zinc-400">진행자 대시보드</span><span class="rounded-md border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 text-[11px] text-zinc-200">진행자</span>'
    right = usage() + f'<a class="{BTN_SOFT}">🛡 어드민</a><span class="text-xs font-medium text-zinc-200">최수민</span><span class="text-xs text-zinc-500">(host@example.com)</span><button class="{BTN_SOFT}">로그아웃</button>'
    rows = ""
    for (nm, d, rel, n, _), i in zip(EPISODES, IDS):
        rows += f'''<tr class="border-t border-white/[0.06]"><td class="py-3.5 pl-5 pr-4"><div class="text-sm font-medium">{nm}</div><div class="mt-0.5 font-mono text-[11px] text-zinc-500">{i}</div></td>
<td class="px-4 font-mono text-xs text-zinc-400"><div>{d}</div><div class="text-[11px] text-zinc-500">{rel}</div></td><td class="px-4">{status(n)}</td>
<td class="py-3.5 pl-4 pr-5"><div class="flex justify-end gap-1.5"><a class="{BTN_MAIN}">진행자로 입장</a><button class="{BTN_SOFT}">🔗 게스트 링크 복사</button><button class="{BTN_SOFT}">📅 캘린더</button><button class="{BTN_SOFT}">↻ 게스트 링크 재발급</button><a class="{BTN_SOFT}">📊 결과</a></div></td></tr>'''
    card = lambda t, p, inner: f'<section class="mt-10"><h2 class="mb-3 text-sm font-semibold text-zinc-200">{t}</h2><div class="rounded-2xl border border-white/[0.08] bg-[#141418] p-5"><p class="text-xs leading-relaxed text-zinc-400">{p}</p>{inner}</div></section>'
    inp = lambda ph, b: f'<div class="mt-3 flex gap-2"><div class="h-10 flex-1 rounded-lg border border-white/[0.1] bg-[#09090B] px-3 py-2.5 text-xs text-zinc-500">{ph}</div><button class="{PRIMARY}">{b}</button></div>'
    body = f'''<main class="mx-auto max-w-[920px] px-6 py-10">
<h1 class="text-2xl font-semibold">새 회차</h1><p class="mt-1 text-sm text-zinc-400">진행자는 로그인된 계정으로 바로 입장하고, 게스트는 초대 링크만으로 로그인·설치 없이 참여합니다.</p>
<div class="mt-5 rounded-2xl border border-white/[0.08] bg-[#141418] p-5"><label class="mb-2 block text-xs text-zinc-300">회차 이름</label><div class="flex gap-2.5"><div class="h-11 flex-1 rounded-lg border border-white/[0.1] bg-[#09090B] px-3 py-3 text-sm text-zinc-500">EP03 · AI 커닝페이퍼 (조명근)</div><button class="{PRIMARY} h-11">회차 만들기</button></div></div>
<section class="mt-10"><div class="mb-3 flex items-center gap-2"><h2 class="text-sm font-semibold text-zinc-200">지난 회차</h2><span class="rounded-full border border-white/[0.08] px-2 font-mono text-[11px] text-zinc-400">5</span></div>
<div class="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#141418]"><table class="w-full text-left"><thead><tr class="text-[12px] text-zinc-500"><th class="py-3 pl-5">회차</th><th class="px-4">날짜</th><th class="px-4">녹화 수</th><th class="pr-5 text-right">동작</th></tr></thead><tbody>{rows}</tbody></table></div></section>
{card("Google 캘린더", "Google 캘린더를 연결하면 회차를 만들 때 게스트 초대 일정을 바로 넣을 수 있습니다.", f'<div class="mt-3"><button class="{PRIMARY}">Google 캘린더 연결</button></div>')}
{card("완료 웹훅 (AI 에이전트 연동)", "녹화 결과 폴더가 준비되면 이 주소로 POST를 보냅니다. 서명 비밀값으로 요청을 검증하세요.", inp("https://example.com/onair-webhook", "저장"))}
{card("API 키 (API · MCP · CLI)", "API · MCP · CLI에서 쓰는 개인 키입니다. 키는 만들 때 한 번만 보여 줍니다.", inp("키 이름 (예: 내 맥북 Claude Code)", "키 만들기") + '<div class="mt-3 rounded-lg border border-white/[0.08] bg-[#09090B] p-3 font-mono text-[11px] text-zinc-400">curl -fsSL https://onair.so/install.sh | sh &amp;&amp; onair login --key oak_…</div><p class="mt-3 text-xs text-zinc-500">아직 만든 키가 없습니다.</p>')}
</main>'''
    page("0-before", sub, right, body)


# ───────────────────────── A. 가볍게 — 구조 유지, 버튼·ID·설정만 접기
def variant_a():
    sub = '<span class="text-zinc-700">/</span><span class="text-[13px] text-zinc-400">대시보드</span>'
    right = usage(f'<a class="{BTN_SOFT}">⚙ 연동 설정</a>{AVATAR}')
    rows = ""
    for idx, (nm, d, rel, n, _) in enumerate(EPISODES):
        main = f'<a class="{BTN_MAIN}">결과 보기</a>' if n else f'<a class="{BTN_MAIN}">입장</a>'
        pop = menu_popup() if idx == 1 else ""
        rows += f'''<tr class="border-t border-white/[0.06]"><td class="py-3.5 pl-5 pr-4 text-sm font-medium">{nm}</td><td class="px-4 text-xs text-zinc-400">{d} <span class="text-zinc-600">· {rel}</span></td><td class="px-4">{status(n)}</td>
<td class="py-3.5 pl-4 pr-4"><div class="relative flex justify-end gap-1.5">{main}<button class="{BTN_SOFT}">🔗 게스트 링크</button>{KEBAB}{pop}</div></td></tr>'''
    body = f'''<main class="mx-auto max-w-[920px] px-6 py-10">
<div class="rounded-2xl border border-white/[0.08] bg-[#141418] p-4"><div class="flex gap-2.5"><div class="h-11 flex-1 rounded-lg border border-white/[0.1] bg-[#09090B] px-3 py-3 text-sm text-zinc-500">새 회차 이름 — 예: EP08 · 게스트 이름</div><button class="{PRIMARY} h-11">＋ 회차 만들기</button></div></div>
<section class="mt-8"><div class="mb-3 flex items-center gap-2"><h2 class="text-sm font-semibold text-zinc-200">회차</h2><span class="rounded-full border border-white/[0.08] px-2 font-mono text-[11px] text-zinc-400">5</span></div>
<div class="rounded-2xl border border-white/[0.08] bg-[#141418]"><table class="w-full text-left"><tbody>{rows}</tbody></table></div></section>
<p class="mt-8 text-center text-xs text-zinc-500">캘린더 연결 · 완료 웹훅 · API 키는 <span class="text-zinc-300 underline">연동 설정</span>으로 옮겼습니다</p>
</main>'''
    page("A-light", sub, right, body)


# ───────────────────────── B. 목록 중심 — Descript Rooms형 (예정/녹화됨 탭 + 설정 분리)
def variant_b():
    sub = '<nav class="ml-4 flex gap-1 text-[13px]"><span class="rounded-md bg-white/[0.07] px-2.5 py-1 text-zinc-100">회차</span><span class="px-2.5 py-1 text-zinc-500">연동 설정</span></nav>'
    right = usage(AVATAR)
    def rows(kind):
        out = ""
        for idx, (nm, d, rel, n, k) in enumerate(EPISODES):
            if k != kind:
                continue
            main = f'<a class="{BTN_MAIN}">결과 보기 →</a>' if n else f'<a class="{BTN_MAIN}">입장 →</a>'
            sec = "" if n else f'<button class="{BTN_SOFT}">🔗 게스트 링크</button>'
            meta = f"{d} · 녹화 {n}회" if n else f"{d} 생성 · 게스트 링크 7일 유효"
            pop = menu_popup() if idx == 0 else ""
            out += f'''<div class="flex items-center justify-between border-t border-white/[0.06] px-5 py-3.5 first:border-t-0"><div><div class="text-sm font-medium">{nm}</div><div class="mt-0.5 text-xs text-zinc-500">{meta}</div></div><div class="relative flex gap-1.5">{sec}{main}{KEBAB}{pop}</div></div>'''
        return out
    body = f'''<main class="mx-auto max-w-[820px] px-6 py-10">
<div class="flex items-end justify-between"><h1 class="text-2xl font-semibold">회차</h1><button class="{PRIMARY}">＋ 새 회차</button></div>
<div class="mt-6 flex gap-5 border-b border-white/[0.07] text-sm"><span class="border-b-2 border-zinc-100 pb-2.5 font-medium">녹화 전 <span class="text-zinc-500">2</span></span><span class="pb-2.5 text-zinc-500">녹화됨 3</span></div>
<div class="mt-4 rounded-2xl border border-white/[0.08] bg-[#141418]">{rows("upcoming")}</div>
<h2 class="mb-3 mt-10 text-xs font-medium uppercase tracking-wide text-zinc-500">(탭 전환 시) 녹화됨</h2>
<div class="rounded-2xl border border-white/[0.08] bg-[#141418] opacity-70">{rows("done")}</div>
</main>'''
    page("B-list", sub, right, body)


# ───────────────────────── C. 사이드바 — Riverside형 (왼쪽 내비 + 카드)
def variant_c():
    right = usage(AVATAR)
    nav = "".join(
        f'<div class="rounded-lg px-3 py-2 text-sm {"bg-white/[0.07] text-zinc-100" if i == 0 else "text-zinc-400"}">{t}</div>'
        for i, t in enumerate(["🎙 회차", "📅 캘린더", "🔔 웹훅", "🔑 API 키"]))
    cards = ""
    for idx, (nm, d, rel, n, _) in enumerate(EPISODES):
        main = f'<a class="{BTN_MAIN} flex-1 justify-center">결과 보기</a>' if n else f'<a class="{BTN_MAIN} flex-1 justify-center">입장</a>'
        pop = menu_popup() if idx == 0 else ""
        cards += f'''<div class="rounded-2xl border border-white/[0.08] bg-[#141418] p-4"><div class="flex items-start justify-between"><div>{status(n)}</div><div class="relative">{KEBAB}{pop}</div></div>
<div class="mt-3 text-sm font-medium leading-snug">{nm}</div><div class="mt-1 text-xs text-zinc-500">{d} · {rel}</div>
<div class="mt-4 flex gap-1.5">{main}<button class="{BTN_SOFT}">🔗 링크</button></div></div>'''
    body = f'''<div class="flex"><aside class="min-h-[calc(100vh-56px)] w-52 border-r border-white/[0.07] p-3"><div class="space-y-0.5">{nav}</div></aside>
<main class="flex-1 px-8 py-8"><div class="flex items-end justify-between"><h1 class="text-2xl font-semibold">회차</h1><button class="{PRIMARY}">＋ 새 회차</button></div>
<div class="mt-6 grid grid-cols-3 gap-3">
<div class="flex min-h-[160px] items-center justify-center rounded-2xl border border-dashed border-white/[0.12] text-sm text-zinc-500">＋ 새 회차</div>{cards}</div></main></div>'''
    page("C-sidebar", "", right, body)


before(); variant_a(); variant_b(); variant_c()
print("built")
