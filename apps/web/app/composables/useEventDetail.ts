import type { InjectionKey } from 'vue';

/** What the match detail needs from the planning that shows it, without threading props through every view. */
export interface EventDetailContext {
  antiSpoiler: Readonly<Ref<boolean>>;
  /** Opens the rule in the editor; `null` when the planning is not the user's programme (shared calendar). */
  viewRule: ((ruleId: string) => void) | null;
}

const KEY: InjectionKey<EventDetailContext> = Symbol('eventDetail');

export function provideEventDetail(ctx: EventDetailContext): void {
  provide(KEY, ctx);
}

/** Outside a planning: no score hidden by the view, no rule to open. */
export function injectEventDetail(): EventDetailContext {
  return inject(KEY, { antiSpoiler: ref(false), viewRule: null });
}
