import type { ActionResult, Ctx } from '../context'
import { player, type Creature } from '../state'
import { actionCost } from '../time'
import { meleeWeaponAttack, meleeWeapons, resolveAttack } from '../combat/attack'

/** Атака игрока движением в клетку с монстром. */
export function playerAttack(ctx: Ctx, target: Creature): ActionResult {
  const p = player(ctx.state)
  const weapons = meleeWeapons(ctx.state, p)
  if (weapons.length === 0) resolveAttack(ctx, p, target)
  for (const weapon of weapons) {
    resolveAttack(ctx, p, target, meleeWeaponAttack(p, weapon))
    if (!ctx.state.creatures[target.id]) break
  }
  return { ok: true, cost: actionCost(p, 'attack') }
}
