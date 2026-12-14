import { reject, type ActionResult, type Ctx } from '../context'
import { player, type GameState } from '../state'
import { phenomenonStatusFor } from '../combat/formulas'
import { meleeWeapons } from '../combat/attack'
import { actionCost } from '../time'

export function coolingKnown(state: GameState): boolean {
  return phenomenonStatusFor(state.knowledge.phenomena?.frost_bolt?.data ?? 0) === 'known'
}

export function coolingAction(ctx: Ctx, itemId: string): ActionResult {
  const { state, events } = ctx
  if (!coolingKnown(state)) return reject('recipeUnknown')
  if (state.now < (state.weaponCooling?.readyAt ?? 0)) return reject('recipeOverheated')
  const p = player(state)
  const weapon = meleeWeapons(state, p).find(({ inst }) => inst.id === itemId)
  if (!weapon) return reject('coolingWeapon')

  state.weaponCooling = { itemId, chargedUntil: state.now + 30, readyAt: state.now + 60 }
  events.push({ type: 'weaponCooled', itemDefId: weapon.inst.defId })
  return { ok: true, cost: actionCost(p, 'item') }
}
