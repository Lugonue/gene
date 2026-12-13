import { ELECTRIC_MUTANT_ID, WARD_AMULET_ID } from '@gene/data'
import { describe, expect, it } from 'vitest'
import { killCreature, resolveAttack } from './combat/attack'
import type { Ctx } from './context'
import { applyCommand } from './game'
import { spawnMonster } from './monsters'
import { itemsAt, player, type GameState } from './state'
import { arenaGame, newTestGame } from './testing'
import { buildView } from './view'
import { ensureLevel } from './world/level'

const mutants = (state: GameState) => Object.values(state.creatures).filter((c) => c.kind === ELECTRIC_MUTANT_ID)
const reload = (state: GameState): GameState => JSON.parse(JSON.stringify(state)) as GameState

describe('электрический мутант', () => {
  it.each([[26, 2], [15, 3], [13, 4], [1, undefined]])(
    'сид %i даёт не более одной встречи на запланированной глубине %s',
    (seed, depth) => {
      let state = reload(newTestGame(seed))
      for (const level of [1, 2, 3, 4]) ensureLevel(state, level)
      const mutant = mutants(state)[0]
      expect(mutants(state).map((c) => c.depth)).toEqual(depth ? [depth] : [])
      if (mutant) killCreature({ state, events: [] }, mutant, player(state), 'hp')
      state = reload(state)
      for (const level of [4, 3, 2, 1]) ensureLevel(state, level)
      expect(mutants(state)).toHaveLength(0)
    },
  )

  it('в ближнем бою бьёт игрока электрическим укусом и появляется в бестиарии', () => {
    let state = arenaGame()
    const p = player(state)
    spawnMonster(state, ELECTRIC_MUTANT_ID, p.depth, p.x + 1, p.y)
    const result = applyCommand(state, { type: 'wait' })
    state = result.state
    const strike = result.events.find((e) => e.type === 'attackHit' || e.type === 'attackMissed')
    expect(strike).toMatchObject({
      attacker: { kind: ELECTRIC_MUTANT_ID },
      target: { id: state.playerId },
      attack: { kind: 'natural', attackId: 'electric_bite', damageType: 'lightning' },
    })
    expect(buildView(state).bestiary).toContainEqual({
      faction: 'Одиночки',
      species: [expect.objectContaining({ kind: ELECTRIC_MUTANT_ID })],
    })
  })

  it('амулет можно подобрать. Он переживает несмертельный удар и спасает ровно один раз', () => {
    const state = arenaGame()
    const p = player(state)
    const mutant = spawnMonster(state, ELECTRIC_MUTANT_ID, p.depth, p.x, p.y)
    killCreature({ state, events: [] }, mutant, p, 'hp')
    const loot = itemsAt(state, p.depth, p.x, p.y).filter((item) => item.defId === WARD_AMULET_ID)
    expect(loot).toHaveLength(1)
    const id = loot[0]!.id
    const picked = applyCommand(state, { type: 'pickup' })
    expect(picked.events).toContainEqual({ type: 'itemPickedUp', itemDefId: WARD_AMULET_ID, count: 1 })

    const ctx: Ctx = { state: reload(picked.state), events: [] }
    const target = player(ctx.state)
    const foe = spawnMonster(ctx.state, 'war_dog', target.depth, target.x + 1, target.y)
    const hit = (): void => {
      for (let i = 0; i < 20; i++) {
        const before = target.hp
        resolveAttack(ctx, foe, target)
        if (target.hp !== before || ctx.events.some((e) => e.type === 'amuletSpent')) return
      }
      throw new Error('боевой удар не нанёс урона')
    }

    expect(applyCommand(ctx.state, { type: 'use', itemId: id }).events).toEqual([
      { type: 'commandRejected', reason: 'notUsable' },
    ])
    hit()
    expect(target.inventory).toContain(id)
    expect(ctx.events).not.toContainEqual({ type: 'amuletSpent' })

    target.hp = 1
    hit()
    expect(ctx.state.status).toBe('active')
    expect(target.hp).toBe(1)
    expect(target.inventory).not.toContain(id)
    expect(ctx.state.items[id]).toBeUndefined()
    expect(ctx.events).toContainEqual({ type: 'amuletSpent' })

    ctx.events = []
    hit()
    expect(ctx.state.status).toBe('dead')
    expect(ctx.events).not.toContainEqual({ type: 'amuletSpent' })
    expect(ctx.events).toContainEqual(expect.objectContaining({ type: 'creatureDied', creature: { id: target.id, kind: 'player' } }))
  })
})
