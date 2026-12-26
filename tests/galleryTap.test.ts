import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { galleryTapGuard } from '../src/galleryTap'

function fixture() {
  const guard = galleryTapGuard()
  const events = guard.listeners
  const point = (x: number, y: number, timeStamp: number, isPrimary = true) =>
    ({
      pointerType: 'touch',
      pointerId: isPrimary ? 1 : 2,
      clientX: x,
      clientY: y,
      timeStamp,
      isPrimary,
    }) as PointerEvent
  const down = (time = 1000) => events.onPointerdownPassive(point(10, 20, time))
  const move = (dx: number, dy: number) => events.onPointermovePassive(point(10 + dx, 20 + dy, 1030))
  const up = (dx = 0, dy = 0) => events.onPointerupPassive(point(10 + dx, 20 + dy, 1400))
  const scroll = (time: number) => guard.scroll({ timeStamp: time } as Event)
  function blocked(pointerType = 'touch', detail = 1) {
    const e = new Event('click', { cancelable: true })
    events.onClickCapture(Object.assign(e, { pointerType, detail }) as unknown as MouseEvent)
    assert.equal(e.defaultPrevented, e.cancelBubble)
    return e.defaultPrevented
  }
  return { guard, events, down, move, up, scroll, blocked, point }
}

test('图鉴 · 手抖仍能点按，滑出后折返、斜划、只收到抬手坐标时都能识别', () => {
  const { down, move, up, blocked } = fixture()
  down()
  move(3, -4)
  up()
  assert.equal(blocked(), false)
  down()
  move(5, 4)
  move(0, 0)
  up()
  assert.equal(blocked(), true)
  down()
  up(0, -6)
  assert.equal(blocked(), true)
  down()
  up()
  assert.equal(blocked(), false)
})

test('图鉴 · 按下时判断停滚保护，按住越过保护期仍拦截，150ms 后新点按立即生效', () => {
  const { down, up, scroll, blocked, guard } = fixture()
  scroll(851)
  down()
  up()
  assert.equal(blocked(), true)
  scroll(850)
  down()
  up()
  assert.equal(blocked(), false)
  down()
  scroll(1010)
  up()
  assert.equal(blocked(), true)
  guard.reset()
  down()
  assert.equal(blocked(), false)
})

test('图鉴 · 多指、触摸取消和旧 WebView 的点击，兼容键盘与鼠标', () => {
  const { down, events, point, blocked } = fixture()
  down()
  events.onPointerdownPassive(point(20, 20, 1010, false))
  assert.equal(blocked(), true)
  down()
  events.onPointercancelPassive()
  assert.equal(blocked('', 0), false)
  assert.equal(blocked('mouse'), false)
  assert.equal(blocked(''), true)
})
