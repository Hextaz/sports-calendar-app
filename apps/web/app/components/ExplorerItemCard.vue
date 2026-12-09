<script setup lang="ts">
import { availabilityLabel, itemKindLabel, participantInitials, type CatalogItem } from '@sc/shared';

/**
 * One catalogue item of the explorer (#13): a single toggle button, `aria-pressed` when it is
 * in « Ta sélection ». The sport is always shown (FLT-15); an item without upcoming match stays
 * selectable and says when it restarts (FLT-16).
 */
const props = defineProps<{ item: CatalogItem; selected: boolean; color?: string; active?: boolean; compact?: boolean }>();
defineEmits<{ toggle: [] }>();

const initials = computed(() => participantInitials({ name: props.item.name, shortName: null }));
const logoFailed = ref(false);
const subtitle = computed(() => [itemKindLabel(props.item), props.item.meta].filter(Boolean).join(' · '));
</script>

<template>
  <button
    type="button"
    :aria-pressed="selected"
    class="group flex w-full min-w-0 items-center gap-3 rounded-card border bg-default p-2.5 text-left transition-colors hover:border-(--ui-border-accented) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    :class="[selected ? 'border-2 p-[9px]' : 'border-default', active ? 'ring-2 ring-primary/25' : '', compact ? 'min-h-11' : 'min-h-14']"
    :style="selected ? { borderColor: color } : undefined"
    @click="$emit('toggle')"
  >
    <span class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-xs font-semibold text-toned">
      <img v-if="item.logoUrl && !logoFailed" :src="item.logoUrl" alt="" class="size-7 object-contain" loading="lazy" @error="logoFailed = true" />
      <span v-else aria-hidden="true">{{ initials }}</span>
    </span>
    <span class="min-w-0 flex-1">
      <span class="block truncate text-sm font-semibold text-highlighted">{{ item.name }}</span>
      <span class="block truncate text-xs text-muted">{{ subtitle }}</span>
      <span v-if="!compact" class="block truncate text-xs" :class="item.upcoming ? 'text-muted' : 'text-toned'">{{ availabilityLabel(item) }}</span>
    </span>
    <span
      class="flex size-6 shrink-0 items-center justify-center rounded-full"
      :class="selected ? 'text-white' : 'bg-elevated text-toned group-hover:bg-accented'"
      :style="selected ? { background: color } : undefined"
      aria-hidden="true"
    >
      <UIcon :name="selected ? 'i-lucide-check' : 'i-lucide-plus'" class="size-4" />
    </span>
  </button>
</template>
