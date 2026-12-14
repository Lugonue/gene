<script setup lang="ts">
defineProps<{
  readyIn: number
  chargedItemId?: string
  targets: { itemId: string; label: string }[]
}>()

const emit = defineEmits<{ activate: [itemId: string] }>()
</script>

<template>
  <div class="cooling-recipe">
    <p v-if="readyIn > 0" class="cooldown">Перегрев Ядра: {{ readyIn }} aut</p>
    <p v-if="targets.length === 0" class="no-weapon">Нет исправного оружия ближнего боя в руках.</p>
    <button
      v-for="(target, index) in targets"
      :key="target.itemId"
      type="button"
      :disabled="readyIn > 0"
      @click="emit('activate', target.itemId)"
    >
      [{{ 'abcd'[index] }}] {{ target.label }}
      <span v-if="chargedItemId === target.itemId"> · охлаждено</span>
    </button>
  </div>
</template>

<style scoped>
.cooling-recipe {
  margin-top: 6px;
}

.cooldown,
.no-weapon {
  color: #8fa9af;
  margin: 4px 0;
}

button {
  display: block;
  margin: 4px 0;
  background: transparent;
  border: 1px solid #2fb7c9;
  color: #5ff0ff;
  padding: 4px 8px;
  cursor: pointer;
  font: inherit;
}

button:focus-visible {
  outline: 2px solid #5ff0ff;
  outline-offset: 2px;
}

button:disabled {
  color: #8fa9af;
  border-color: #406169;
  cursor: default;
}
</style>
