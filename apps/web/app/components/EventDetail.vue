<script setup lang="ts">
import { shortTitle, type EventView, type RuleDisplay } from '@sc/shared';

/**
 * Match detail opened by clicking an event (#12): floating window next to it on a computer, kept inside the screen,
 * bottom sheet on mobile (< 768 px). Focus trapped inside, Escape closes. The popover is labelled by
 * its trigger (Reka sets aria-labelledby to it), the sheet by its title: the default slot is the trigger,
 * a single button whose text or aria-label names the event.
 */
defineProps<{ event: EventView; rules: RuleDisplay[] }>();

const open = ref(false);
const desktop = useIsDesktop();
</script>

<template>
  <!-- never taller than the room left on screen (Reka's available height): the detail scrolls instead of being cut -->
  <UPopover
    v-if="desktop"
    v-model:open="open"
    modal
    :content="{ side: 'right', align: 'start', sideOffset: 6, collisionPadding: 12 }"
    :ui="{ content: 'max-h-(--reka-popover-content-available-height) overflow-y-auto overscroll-contain rounded-dialog shadow-dialog' }"
  >
    <slot />
    <template #content>
      <div class="w-90 max-w-[calc(100vw-24px)]">
        <EventDetailBody :event="event" :rules="rules" @close="open = false" />
      </div>
    </template>
  </UPopover>
  <UDrawer v-else v-model:open="open" :title="shortTitle(event)" description="Détail de l'événement">
    <slot />
    <template #content>
      <div class="max-h-[85dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        <EventDetailBody :event="event" :rules="rules" @close="open = false" />
      </div>
    </template>
  </UDrawer>
</template>
