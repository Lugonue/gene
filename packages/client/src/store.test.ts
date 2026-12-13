import { expect, it } from 'vitest'
import type { LogMessage } from '@gene/core'
import { pushLog, store } from './store'

it('сворачивает одинаковые удары только при совпадении урона', () => {
  const hit = (turn: number, damage: number): LogMessage => ({
    turn,
    text: 'Ты ранишь гоблина.',
    kind: 'narrative',
    note: `Нанесено урона: ${damage}`,
  })

  pushLog([hit(1, 4)], true)
  pushLog([hit(2, 4)])
  pushLog([hit(3, 7)])

  expect(store.log).toMatchObject([
    { turn: 2, count: 2, note: 'Нанесено урона: 4' },
    { turn: 3, count: 1, note: 'Нанесено урона: 7' },
  ])
})
