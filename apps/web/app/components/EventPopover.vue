<script setup lang="ts">
import type { EventView, RuleDisplay } from '@sc/shared';

/** Detail of a grid slot on click, until the match dialog (#12). */
defineProps<{ event: EventView; rules: RuleDisplay[] }>();
</script>

<template>
  <UPopover :content="{ side: 'right', align: 'start', collisionPadding: 12 }">
    <slot />
    <template #content>
      <div class="w-80 max-w-[calc(100vw-24px)] p-2">
        <EventCard :event="event" :rules="rules" />
      </div>
    </template>
  </UPopover>
</template>
