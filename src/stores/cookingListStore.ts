import { create } from 'zustand';
import { getStorageItem, setStorageItem } from './storage';

export const COOKING_LIST_KEY = 'cooking_list';

export interface CookingListItem {
  id: string;
  name: string;
  description?: string;
  image_path?: string;
  category: string;
  tags?: {
    cuisines: string[];
    flavors: string[];
    scenes: string[];
  };
  servings: number;
  addedAt: number;
}

interface CookingListState {
  items: CookingListItem[];
  hydrate: () => void;
  addItem: (
    item: Omit<CookingListItem, 'servings' | 'addedAt'>,
    servings?: number
  ) => void;
  updateServings: (id: string, delta: number) => void;
  removeItem: (id: string) => void;
  clearList: () => void;
}

function loadCookingList(): CookingListItem[] {
  const raw = getStorageItem<string | CookingListItem[]>(COOKING_LIST_KEY);
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CookingListItem[]) : [];
  } catch {
    return [];
  }
}

function persistCookingList(items: CookingListItem[]): void {
  setStorageItem(COOKING_LIST_KEY, JSON.stringify(items));
}

export const useCookingListStore = create<CookingListState>((set, get) => ({
  items: loadCookingList(),

  hydrate: () => {
    set({ items: loadCookingList() });
  },

  addItem: (item, servings = 1) => {
    const current = get().items;
    const existingIndex = current.findIndex(entry => entry.id === item.id);
    let next: CookingListItem[];

    if (existingIndex >= 0) {
      next = current.map((entry, idx) =>
        idx === existingIndex
          ? { ...entry, servings: entry.servings + servings }
          : entry
      );
    } else {
      next = [
        ...current,
        {
          ...item,
          servings,
          addedAt: Date.now(),
        },
      ];
    }

    persistCookingList(next);
    set({ items: next });
  },

  updateServings: (id, delta) => {
    const next = get()
      .items.map(entry =>
        entry.id === id ? { ...entry, servings: entry.servings + delta } : entry
      )
      .filter(entry => entry.servings > 0);
    persistCookingList(next);
    set({ items: next });
  },

  removeItem: id => {
    const next = get().items.filter(entry => entry.id !== id);
    persistCookingList(next);
    set({ items: next });
  },

  clearList: () => {
    persistCookingList([]);
    set({ items: [] });
  },
}));
