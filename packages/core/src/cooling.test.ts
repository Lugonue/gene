import { describe, expect, it } from 'vitest'
import { PHENOMENON_THRESHOLDS } from './combat/formulas'
import { applyCommand } from './game'
import { player } from './state'
import { arenaGame } from './testing'
import { buildView } from './view'

function learnedCooling() {
  const state = arenaGame(1)
  state.knowledge.phenomena = { frost_bolt: { data: PHENOMENON_THRESHOLDS.known, n: 1 } }
  return state
}

describe('охлаждение оружия', () => {
  it('отклоняет команду до изучения ледяной стрелы без траты хода', () => {
    const state = arenaGame(1)
    const itemId = player(state).equipment.weapon!
    const result = applyCommand(state, { type: 'coolWeapon', itemId })
    expect(result.events).toEqual([{ type: 'commandRejected', reason: 'recipeUnknown' }])
    expect(result.state).toBe(state)
  })

  it('заряжает оружие за ход и отклоняет повторную активацию при перегреве', () => {
    const state = learnedCooling()
    const itemId = player(state).equipment.weapon!
    const result = applyCommand(state, { type: 'coolWeapon', itemId })
    expect(result.state.turn).toBe(state.turn + 1)
    expect(result.state.weaponCooling?.itemId).toBe(itemId)
    expect(result.events).toContainEqual({ type: 'weaponCooled', itemDefId: 'short_sword' })

    const retry = applyCommand(result.state, { type: 'coolWeapon', itemId })
    expect(retry.events).toEqual([{ type: 'commandRejected', reason: 'recipeOverheated' }])
    expect(retry.state).toBe(result.state)
  })

  it('при снятии оружия заряд пропадает, а перегрев сохраняется', () => {
    const state = learnedCooling()
    const itemId = player(state).equipment.weapon!
    const cooled = applyCommand(state, { type: 'coolWeapon', itemId }).state
    const unequipped = applyCommand(cooled, { type: 'unequip', slot: 'weapon' }).state
    expect(unequipped.weaponCooling?.itemId).toBeUndefined()
    expect(unequipped.weaponCooling?.readyAt).toBe(cooled.weaponCooling?.readyAt)
    expect(buildView(unequipped).phenomena[0]?.recipe?.cooling?.targets).toEqual([])
  })

  it('заряд рассеивается раньше перегрева, затем оружие можно охладить снова', () => {
    let state = learnedCooling()
    const itemId = player(state).equipment.weapon!
    state = applyCommand(state, { type: 'coolWeapon', itemId }).state
    for (let i = 0; i < 2; i++) state = applyCommand(state, { type: 'wait' }).state
    expect(buildView(state).phenomena[0]?.recipe?.cooling).toMatchObject({ readyIn: 30 })
    expect(buildView(state).phenomena[0]?.recipe?.cooling?.chargedItemId).toBeUndefined()

    for (let i = 0; i < 3; i++) state = applyCommand(state, { type: 'wait' }).state
    const result = applyCommand(state, { type: 'coolWeapon', itemId })
    expect(result.events).toContainEqual({ type: 'weaponCooled', itemDefId: 'short_sword' })
  })
})
