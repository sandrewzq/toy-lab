// The 200 × 100 deck is a pair of square tiles. Heights and wheel dimensions
// are illustrative. The two couplings together add 37 mm at a 75 mm pitch.
type Point = number[]
const round = (v: number) => Math.round(v * 100) / 100
const xy = (v: Point) => round(v[0]) + ',' + round(v[1])
const offset = (p: Point, q: Point) => p.map((v, i) => v - q[i])

export function deckTexture(id: string, colors: string[], old: boolean) {
  const [tint, dark, light, core] = colors
  const magnet = old ? '#9fadb9' : '#25354c'
  let svg = `<linearGradient id="${id}deck" x2="85%" y2="100%"><stop stop-color="${light}"/><stop offset=".44" stop-color="${tint}"/><stop offset="1" stop-color="${core}"/></linearGradient>
    <g id="${id}"><rect x=".5" y=".5" width="99" height="49" rx="1.7" fill="url(#${id}deck)" stroke="${dark}"/>
    <rect x="3.8" y="3.8" width="92.4" height="42.4" rx="1.3" fill="${light}" fill-opacity=".23" stroke="${dark}" stroke-width=".65"/> `
  const ribs = 'M25 4V46 M50 2V48 M75 4V46 M4 25H96'
  svg += `<path d="${ribs}" stroke="${dark}" stroke-width="1.45"/><path d="${ribs}" stroke="${light}" stroke-width=".55" transform="translate(.45 .45)"/>`
  for (const x of [1.8, 25, 50, 75, 98.2])
    for (const y of [1.8, 25, 48.2])
      svg += `<circle cx="${x}" cy="${y}" r="1.15" fill="${light}" stroke="${dark}" stroke-width=".6"/>`
  for (const angle of [0, 180]) {
    svg += `<g transform="rotate(${angle} 50 25)" fill="${magnet}" opacity=".82">`
    for (const x of [5, 30, 55, 80]) svg += `<rect x="${x}" y="1" width="15" height="2.2" rx=".5"/>`
    for (const y of [5, 30]) svg += `<rect x="1" y="${y}" width="2.2" height="15" rx=".5"/>`
    svg += '</g>'
  }
  return svg + '</g>'
}

// Project all rigid parts in the deck's own frame. Wheel axles run across
// the short dimension. Hook and pin stay on their respective ends on turns.
export function chassis(v: Point[], vertical: Point, colors: string[], old: boolean) {
  const [tint, dark, light, core] = colors
  const u = offset(v[1], v[0]),
    w = offset(v[3], v[0])
  const at = (x: number, y: number, z: number) =>
    v[0].map((a, i) => a + (u[i] * x) / 200 + (w[i] * y) / 100 + (vertical[i] * z) / 100)
  const poly = (p: Point[], fill: string, stroke = dark) =>
    `<polygon points="${p.map(xy).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-linejoin="round" stroke-width="1.1"/>`
  const plane = (c: Point, a: Point, b: Point) =>
    `matrix(${xy(offset(a, c))} ${xy(offset(b, c))} ${xy(c)})`
  const horizontal = (x: number, z: number) => plane(at(x, 50, z), at(x + 1, 50, z), at(x, 51, z))
  const rubber = old ? '#96a6b9' : '#1c2332'
  const rim = old ? '#c0cbd7' : '#3d4657'
  const nearY = w[2] > 0 ? 100 : 0
  const nearX = u[2] > 0 ? 200 : 0
  const ground: Point[] = []
  const bounds: Point[] = []
  function wheels(y: number) {
    let svg = ''
    const inner = y === 0 ? 14 : 86
    const outer = y === 0 ? -1 : 101
    const front = y === nearY ? outer : inner
    const back = y === nearY ? inner : outer
    for (const x of [35, 165]) {
      ground.push(at(x, y, -56))
      const c = at(x, front, -32)
      // Tangent points of the projected tread are shared by the two end caps.
      const start = Math.atan2(-vertical[2], u[2]) - Math.PI / 2
      const arc = (side: number) =>
        Array.from({ length: 21 }, (_, i) => {
          const a = start + (i * Math.PI) / 20
          return at(x + 24 * Math.cos(a), side, -32 - 24 * Math.sin(a))
        })
      const tread = [...arc(back), ...arc(front).reverse()]
      const face = plane(c, at(x + 1, front, -32), at(x, front, -33))
      svg += `<g class="wheel">${poly(tread, rubber, rubber)}
        <g transform="${face}"><circle r="24" fill="${rim}" stroke="${rubber}" stroke-width="1.4"/>
        <circle r="21" fill="${rubber}" opacity=".55"/>
        <path d="M-19 -10 A21 21 0 0 1 15 -15" fill="none" stroke="white" stroke-opacity=".26" stroke-width="1.3" stroke-linecap="round"/>
        <circle r="6" fill="${rim}" stroke="${rubber}" stroke-width="1.2"/><circle r="2.4" fill="${rubber}"/></g></g>`
      bounds.push(...tread, ...arc(front).map((p) => p.map((n, i) => 2 * c[i] - n)))
    }
    return svg
  }
  function coupler(x: number) {
    const ring = x === 200
    const end = ring ? 216 : -16
    const neck = ring ? 206 : -16
    const side = [at(x, 41, -7), at(neck, 44, -7), at(neck, 56, -7), at(x, 59, -7)]
    let svg = poly(side, core)
    if (ring) {
      // Visible outer half of the cylinder, then the inner wall and annular top.
      const start = Math.atan2(w[2], u[2]) - Math.PI / 2
      const half = (radius: number, z: number, angle: number) =>
        Array.from({ length: 25 }, (_, i) => {
          const t = angle + (i * Math.PI) / 24
          return at(end + radius * Math.cos(t), 50 + radius * Math.sin(t), z)
        })
      for (const radius of [7, 12]) {
        const a = radius === 7 ? start + Math.PI : start
        svg += poly(
          [...half(radius, -13, a), ...half(radius, -7, a).reverse()],
          radius === 7 ? dark : core,
        )
      }
      svg += `<g transform="${horizontal(end, -7)}"><circle r="9.5" fill="none" stroke="${tint}" stroke-width="5"/><circle r="11.5" fill="none" stroke="${light}"/><circle r="7" fill="none" stroke="${dark}"/></g>`
    } else {
      for (const z of [-12, 6]) {
        svg += `<circle transform="${horizontal(end, z)}" r="5.33" fill="${tint}" stroke="${dark}"/>`
        if (z === -12) {
          const angle = Math.atan2(w[2], u[2]) + Math.PI / 2
          const edge = (s: number, h: number) =>
            at(end + s * 5.33 * Math.cos(angle), 50 + s * 5.33 * Math.sin(angle), h)
          svg += poly([edge(1, -12), edge(-1, -12), edge(-1, 6), edge(1, 6)], core)
        }
      }
      svg += `<circle transform="${horizontal(end, 6)}" r="3" fill="${dark}" stroke="${light}" stroke-width=".8"/>`
    }
    const r = ring ? 12 : 5.33
    for (const dx of [-r, r])
      for (const dy of [-r, r]) for (const z of [-13, 6]) bounds.push(at(end + dx, 50 + dy, z))
    return `<g class="${ring ? 'hitch-ring' : 'hitch-pin'}">${svg}</g>`
  }
  const wall = (x: number, y: number, X: number, Y: number, fill: string) =>
    poly([at(x, y, 0), at(X, Y, 0), at(X, Y, -21), at(x, y, -21)], fill)
  let svg = coupler(200 - nearX) + wheels(100 - nearY)
  svg += wall(nearX, 0, nearX, 100, core) + wall(0, nearY, 200, nearY, tint)
  for (const x of [8, 62, 100, 138, 192])
    svg += `<path d="M${xy(at(x, nearY, -2))}L${xy(at(x, nearY, -19))}" stroke="${dark}" stroke-width="2" opacity=".6"/>`
  svg += wheels(nearY) + coupler(nearX)
  return { svg, bounds, ground }
}
