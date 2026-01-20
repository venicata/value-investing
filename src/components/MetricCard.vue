<template>
  <div class="flex justify-between items-center p-3 rounded-lg border border-gray-100 bg-white shadow-sm relative group">
    <div class="flex items-center gap-1">
      <span class="text-sm text-gray-500 font-medium">{{ label }}</span>
      <InfoTooltip v-if="info" :content="info" />
    </div>
    <span class="font-bold border px-2 py-0.5 rounded text-sm transition-all" :class="$attrs.class">
      <slot>{{ value }}</slot>
    </span>
  </div>
</template>

<script setup>
import InfoTooltip from './InfoTooltip.vue';
defineProps(['label', 'value', 'info']);
</script>

<style scoped>
/* Ensure class from parent is applied correctly */
</style>
