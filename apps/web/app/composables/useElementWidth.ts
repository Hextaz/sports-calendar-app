/** Width of an element, kept up to date by a ResizeObserver (0 until mounted, and during server rendering). */
export function useElementWidth(el: Readonly<Ref<HTMLElement | null>>): Readonly<Ref<number>> {
  const width = ref(0);
  let observer: ResizeObserver | undefined;
  onMounted(() => {
    observer = new ResizeObserver(([entry]) => {
      if (entry) width.value = entry.contentRect.width;
    });
    watch(
      el,
      (node, previous) => {
        if (previous) observer?.unobserve(previous);
        if (node) {
          width.value = node.getBoundingClientRect().width;
          observer?.observe(node);
        }
      },
      { immediate: true },
    );
  });
  onBeforeUnmount(() => observer?.disconnect());
  return width;
}
