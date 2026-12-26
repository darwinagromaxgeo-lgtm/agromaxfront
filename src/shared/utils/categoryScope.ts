import type { Category } from '../types';

export function categoryAndDescendants(categories: Category[], selectedId: string) {
  const included = new Set<string>();
  if (!selectedId) return included;
  const pending = [selectedId];
  for (const id of pending) {
    if (included.has(id)) continue;
    included.add(id);
    pending.push(...categories.filter(category => category.parentId === id).map(category => category.id));
  }
  return included;
}
