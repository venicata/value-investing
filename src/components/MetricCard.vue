<template>
  <div class="flex justify-between items-center p-3 rounded-lg border border-gray-100 bg-white shadow-sm">
    <span class="text-sm text-gray-500 font-medium">{{ label }}</span>
    <span class="font-bold border px-2 py-0.5 rounded text-sm transition-all" :class="$attrs.class">
      <slot>{{ value }}</slot>
    </span>
  </div>
</template>

<script setup>
defineProps(['label', 'value']);
</script>

<style scoped>
/* Ensure class from parent is applied correctly */
</style>
