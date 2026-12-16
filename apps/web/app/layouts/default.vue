<template>
  <!-- docs/design/README.md « Structure de page » : left column + main area, stacked when narrow. -->
  <div class="flex flex-wrap items-start gap-5 p-3 md:p-6">
    <!-- Below 768 px the bottom bar's « Règles » replaces the column (mockup 06). Sticky: stays in view along a long week or list. -->
    <div class="hidden min-w-0 md:sticky md:top-[calc(var(--ui-header-height)+24px)] md:block" style="flex: 1 1 280px; max-width: 300px">
      <AppSidebar />
    </div>
    <main class="min-w-0" style="flex: 999 1 560px">
      <slot />
    </main>
  </div>
</template>
