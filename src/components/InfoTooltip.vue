<template>
  <div class="relative inline-block group ml-1 align-middle">
    <Info class="w-3.5 h-3.5 text-gray-400 hover:text-blue-500 cursor-help transition-colors" />
    
    <div 
      :class="[
        'absolute left-1/2 -translate-x-1/2 w-64 p-3 bg-gray-900 text-white text-[11px] rounded-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-[9999] shadow-2xl pointer-events-none border border-gray-700',
        placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
      ]"
    >
      <div class="leading-relaxed" v-html="content"></div>
      
      <!-- Arrow -->
      <div 
        :class="[
          'absolute left-1/2 -translate-x-1/2 border-8 border-transparent',
          placement === 'bottom' ? 'bottom-full border-b-gray-900' : 'top-full border-t-gray-900'
        ]"
      ></div>
    </div>
  </div>
</template>

<script setup>
import { Info } from 'lucide-vue-next';

defineProps({
  content: {
    type: String,
    required: true
  },
  placement: {
    type: String,
    default: 'top',
    validator: (value) => ['top', 'bottom'].includes(value)
  }
});
</script>
