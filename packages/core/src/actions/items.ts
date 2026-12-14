// Действия с предметами: подобрать, бросить, надеть/снять, применить, разобрать.
import { ITEMS, SLOTS, type SlotId } from '@gene/data'
import { reject, type ActionResult, type Ctx } from '../context'
import { INVENTORY_SIZE, itemsAt, player, type BodyPartState, type Creature, type ItemInstance } from '../state'
import { actionCost } from '../time'
import { findPart, holdsTwoHandedWeapon, isEquipped, slotsForItem, supportSlot, weaponHand } from '../body'
import { consumeOne, destroyItem, dropToFloor, giveItem, needsSlot } from '../items'
import { encounterItemType, gainSkillXp, studyItemType } from '../knowledge'
import { healCreature, isDamagedPart, isFullyHealthy } from '../health'
import { updateAlert } from '../alert'
import {
  SKILL_XP,
  STUDY_GAIN,
  durabilityEfficiency,
  organicHealCap,
  potionHeal,
  repairAmount,
  stageIndex,
  treatOneStage,
  woundStageFor,
} from '../combat/formulas'

function ownItem(p: Creature, ctx: Ctx, itemId: unknown): ItemInstance | undefined {
  if (typeof itemId !== 'string' || !p.inventory.includes(itemId)) return undefined
  return ctx.state.items[itemId]
}

function cost(ctx: Ctx): ActionResult {
  return { ok: true, cost: actionCost(player(ctx.state), 'item') }
}

export function pickupAction(ctx: Ctx): ActionResult {
  const { state } = ctx
  const p = player(state)
  const here = itemsAt(state, p.depth, p.x, p.y)
  if (here.length === 0) return reject('nothingHere')
  if (collectItems(ctx, here, false).length === here.length) return reject('inventoryFull')
  return cost(ctx)
}

type AutomaticUse =
  | { kind: 'equip'; slot: SlotId }
  | { kind: 'use'; targetPartId?: string; targetItemId?: string }

function treatmentTarget(p: Creature, material: BodyPartState['material']): BodyPartState | undefined {
  return p.parts
    .filter((part) =>
      part.material === material &&
      part.wound !== 'severed' &&
      ((material === 'organic' && part.needsTreatment) || treatOneStage(part) > part.hp),
    )
    .sort((a, b) => stageIndex(b.wound) - stageIndex(a.wound) || a.hp / a.maxHp - b.hp / b.maxHp)[0]
}

function autoUse(ctx: Ctx, p: Creature, inst: ItemInstance): AutomaticUse | undefined {
  const def = ITEMS[inst.defId]
  if (!def) return
  if (def.category !== 'consumable') {
    if (durabilityEfficiency(inst) <= 0) return
    const allowed = slotsForItem(p, inst.defId).filter((slot) => weaponHand(p, slot)?.wound !== 'severed')
    const slot = freeSlot(ctx, p, inst.defId, allowed)
    if (slot) return { kind: 'equip', slot }
    return
  }
  if (
    def.effect === 'healPotion' &&
    (p.hp < p.maxHp || p.parts.some(
      (part) => part.material === 'organic' && part.wound !== 'severed' && part.hp < organicHealCap(part),
    ))
  ) return { kind: 'use' }
  if (def.effect === 'bandage' || def.effect === 'repairKit') {
    const part = treatmentTarget(p, def.effect === 'bandage' ? 'organic' : 'bionic')
    if (part) return { kind: 'use', targetPartId: part.defId }
  }
  if (def.effect === 'repairKit') {
    const target = Object.values(p.equipment)
      .map((id) => ctx.state.items[id])
      .find((item) => item?.maxDurability !== undefined && (item.durability ?? 0) < item.maxDurability)
    if (target) return { kind: 'use', targetItemId: target.id }
  }
}

/** Собирает предметы и возвращает те, которые остались на полу. */
export function collectItems(ctx: Ctx, here: ItemInstance[], applicableOnly: boolean): ItemInstance[] {
  const { state } = ctx
  const p = player(state)
  return here.filter((inst) => {
    const action = autoUse(ctx, p, inst)
    if (applicableOnly && !action) return true
    const count = inst.count ?? 1
    const usedImmediately = action?.kind === 'use' && count === 1
    if (!usedImmediately && p.inventory.length >= INVENTORY_SIZE && needsSlot(state, p, inst.defId)) return true
    const carried = giveItem(state, p, inst)
    ctx.events.push({ type: 'itemPickedUp', itemDefId: inst.defId, count })
    encounterItemType(ctx, inst.defId)
    if (action?.kind === 'equip') equipAction(ctx, carried.id, action.slot)
    if (action?.kind === 'use') useAction(ctx, carried.id, action.targetPartId, action.targetItemId)
    return false
  })
}

export function dropAction(ctx: Ctx, itemId: string): ActionResult {
  const p = player(ctx.state)
  const inst = ownItem(p, ctx, itemId)
  if (!inst) return reject('noItem')
  const slot = isEquipped(p, inst.id)
  if (slot) ctx.events.push({ type: 'itemUnequipped', itemDefId: inst.defId, slot })
  dropToFloor(ctx.state, p, inst)
  ctx.events.push({ type: 'itemDropped', itemDefId: inst.defId, count: inst.count ?? 1, owner: { id: p.id, kind: p.kind } })
  return cost(ctx)
}

function extraOccupiedSlot(ctx: Ctx, p: Creature, defId: string, slot: SlotId): SlotId | undefined {
  const def = ITEMS[defId]
  if (slot === 'weapon' && def?.category === 'weapon' && def.twoHanded) {
    return supportSlot(p) ?? supportSlot(p, undefined, true)
  }
  if (slot !== 'weapon' && weaponHand(p, slot) && holdsTwoHandedWeapon(ctx.state, p) && !supportSlot(p, slot)) {
    return 'weapon'
  }
}

function freeSlot(ctx: Ctx, p: Creature, defId: string, allowed: SlotId[]): SlotId | undefined {
  return allowed.find((slot) => {
    const other = extraOccupiedSlot(ctx, p, defId, slot)
    return !p.equipment[slot] && !(other && p.equipment[other])
  })
}

export function equipAction(ctx: Ctx, itemId: string, slot?: SlotId): ActionResult {
  const p = player(ctx.state)
  const inst = ownItem(p, ctx, itemId)
  if (!inst) return reject('noItem')
  const allowed = slotsForItem(p, inst.defId)
  if (allowed.length === 0) return reject('cannotEquip')
  if (slot !== undefined && !allowed.includes(slot)) return reject('cannotEquip')
  const current = isEquipped(p, inst.id)
  const target = slot ?? freeSlot(ctx, p, inst.defId, allowed) ?? allowed[0]!
  if (current === target) return reject('invalid')
  if (current) {
    delete p.equipment[current]
  }
  const other = extraOccupiedSlot(ctx, p, inst.defId, target)
  unequipSlot(ctx, p, target)
  if (other) unequipSlot(ctx, p, other)
  p.equipment[target] = inst.id
  ctx.events.push({ type: 'itemEquipped', itemDefId: inst.defId, slot: target })
  encounterItemType(ctx, inst.defId)
  return cost(ctx)
}

export function unequipAction(ctx: Ctx, slot: SlotId): ActionResult {
  const p = player(ctx.state)
  if (typeof slot !== 'string' || !Object.hasOwn(SLOTS, slot)) return reject('invalid')
  if (!unequipSlot(ctx, p, slot)) return reject('slotEmpty')
  return cost(ctx)
}

function unequipSlot(ctx: Ctx, p: Creature, slot: SlotId): boolean {
  const id = p.equipment[slot]
  const inst = id ? ctx.state.items[id] : undefined
  delete p.equipment[slot]
  if (!inst) return false
  ctx.events.push({ type: 'itemUnequipped', itemDefId: inst.defId, slot })
  return true
}

export function useAction(ctx: Ctx, itemId: string, targetPartId?: string, targetItemId?: string): ActionResult {
  const p = player(ctx.state)
  const inst = ownItem(p, ctx, itemId)
  if (!inst) return reject('noItem')
  const def = ITEMS[inst.defId]
  if (!def || def.category !== 'consumable') return reject('notUsable')

  switch (def.effect) {
    case 'ammo':
    case 'deathWard':
      return reject('notUsable')
    case 'bandage': {
      if (targetPartId === undefined) return reject('needTarget')
      const part = findPart(p, targetPartId)
      if (!part) return reject('wrongTarget')
      if (part.material !== 'organic') return reject('bandageOnBionic')
      if (!isDamagedPart(part)) return reject('notDamaged')
      const from = part.wound
      part.hp = treatOneStage(part)
      part.needsTreatment = false
      part.wound = woundStageFor(part)
      ctx.events.push({ type: 'bandageApplied', partId: part.defId, from, to: part.wound })
      break
    }
    case 'healPotion': {
      if (isFullyHealthy(p)) return reject('fullHealth')
      const before = p.hp
      healCreature(p, potionHeal(p))
      ctx.events.push({ type: 'potionDrunk', healed: p.hp - before })
      updateAlert(ctx, p)
      break
    }
    case 'repairKit': {
      if (targetItemId !== undefined) {
        const target = ownItem(p, ctx, targetItemId)
        if (!target || target.maxDurability === undefined) return reject('wrongTarget')
        if ((target.durability ?? 0) >= target.maxDurability) return reject('notDamaged')
        target.durability = Math.min(target.maxDurability, (target.durability ?? 0) + repairAmount(target))
        ctx.events.push({
          type: 'itemRepaired',
          itemDefId: target.defId,
          durability: target.durability,
          maxDurability: target.maxDurability,
        })
      } else if (targetPartId !== undefined) {
        const part = findPart(p, targetPartId)
        if (!part) return reject('wrongTarget')
        if (part.material !== 'bionic') return reject('repairOnOrganic')
        if (!isDamagedPart(part)) return reject('notDamaged')
        const from = part.wound
        part.hp = treatOneStage(part)
        part.wound = woundStageFor(part)
        ctx.events.push({ type: 'partRepaired', partId: part.defId, from, to: part.wound })
      } else return reject('needTarget')
      break
    }
  }
  consumeOne(ctx.state, p, inst)
  return cost(ctx)
}

export function disassembleAction(ctx: Ctx, itemId: string): ActionResult {
  const p = player(ctx.state)
  const inst = ownItem(p, ctx, itemId)
  if (!inst) return reject('noItem')
  const def = ITEMS[inst.defId]
  if (!def || def.category === 'consumable') return reject('notUsable')
  const slot = isEquipped(p, inst.id)
  if (slot) ctx.events.push({ type: 'itemUnequipped', itemDefId: inst.defId, slot })
  destroyItem(ctx.state, p, inst)
  // Сломанные предметы дают столько же данных, сколько целые.
  ctx.events.push({ type: 'itemDisassembled', itemDefId: def.id, skill: def.skill })
  gainSkillXp(ctx, def.skill, SKILL_XP.disassemble, false)
  studyItemType(ctx, def.id, STUDY_GAIN.disassemble)
  return cost(ctx)
}

/** Данные о надетых предметах копятся с каждым действием игрока. */
export function studyWornItems(ctx: Ctx): void {
  const p = player(ctx.state)
  for (const id of Object.values(p.equipment)) {
    const inst = id ? ctx.state.items[id] : undefined
    if (inst) studyItemType(ctx, inst.defId, STUDY_GAIN.wornPerAction)
  }
}
