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
  /** Open the editor straight on the rule wizard (« Ajouter » of the left column). */
  const addRule = useState('editorAddRule', () => false);
  const subscribeOpen = useState('subscribeOpen', () => false);

  function openNew(p?: EditorPreset) {
    editing.value = 'new';
    addRule.value = false;
    preset.value = p ? { name: p.name, rules: structuredClone(p.rules) } : null;
    editorOpen.value = true;
  }

  function openEdit(options: { addRule?: boolean } = {}) {
    editing.value = 'active';
    preset.value = null;
    addRule.value = options.addRule ?? false;
    editorOpen.value = true;
  }

  return { editorOpen, editing, preset, addRule, subscribeOpen, openNew, openEdit };
}
