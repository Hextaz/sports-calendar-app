import type { FilterRule } from '@sc/shared';

export interface EditorPreset {
  name: string;
  rules: FilterRule[];
}

/**
 * Calendar editor and subscription dialog are mounted once (app.vue) and opened
 * from the header, the left column, the bottom bar or the page.
 */
export function usePanels() {
  const editorOpen = useState('editorOpen', () => false);
  const editing = useState<'new' | 'active'>('editorMode', () => 'new');
  const preset = useState<EditorPreset | null>('editorPreset', () => null);
  const subscribeOpen = useState('subscribeOpen', () => false);

  function openNew(p?: EditorPreset) {
    editing.value = 'new';
    preset.value = p ? { name: p.name, rules: structuredClone(p.rules) } : null;
    editorOpen.value = true;
  }

  function openEdit() {
    editing.value = 'active';
    preset.value = null;
    editorOpen.value = true;
  }

  return { editorOpen, editing, preset, subscribeOpen, openNew, openEdit };
}
