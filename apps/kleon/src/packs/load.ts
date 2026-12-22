// Each pack is its own download, fetched when someone opens or adds it.
import type { PACKS } from './counts.ts';

export type PackId = typeof PACKS[number]['id'];
export const LOAD: Record<PackId, () => Promise<{ default: unknown }>> = {
  warehouse: () => import('./warehouse.ts'), bank: () => import('./bank.ts'), shop: () => import('./shop.ts'), cafe: () => import('./cafe.ts'),
  hotel: () => import('./hotel.ts'), courier: () => import('./courier.ts'), calls: () => import('./calls.ts'), factory: () => import('./factory.ts'),
};
/** How the library remembers where a row came from. */
export const sourceOf = (id: PackId | 'talks') => id === 'talks' ? 'Kleon: conversations 1' : id === 'bank' ? 'Kleon: bank branch 1' : `Kleon: ${id} 1`;
