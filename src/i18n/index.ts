import { id } from './id';

export type TextKey = keyof typeof id;

/** Looks up a UI string and fills `{name}` placeholders. */
export function t(key: TextKey, params: Record<string, string | number> = {}): string {
  return id[key].replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''));
}
