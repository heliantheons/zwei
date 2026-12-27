import request from './api';
import type { RecipeDetail } from './recipe';

export type StoreStatus = 'want' | 'cooked';

export interface StoreDish {
  name: string;
  recipe_id?: string;
}

export interface StoreInfo {
  id: string;
  amap_poi_id?: string;
  name: string;
  city: string;
  address: string;
  cuisine: string;
  rating?: string;
  cost?: string;
  latitude?: number;
  longitude?: number;
  dishes: StoreDish[];
  created_at?: string;
}

export interface StoreCandidate {
  store_id?: string;
  amap_poi_id?: string;
  name: string;
  city: string;
  address: string;
  cuisine: string;
  rating?: string;
  cost?: string;
  distance?: number;
  latitude?: number;
  longitude?: number;
  dishes: StoreDish[];
}

export interface SuggestStoresResponse {
  input_kind:
    'nearby' | 'amap_poi' | 'address' | 'shop_query' | 'rejected' | 'manual';
  city?: string;
  keyword?: string;
  hint?: string;
  items: StoreCandidate[];
}

export interface UserStoreItem {
  store_id: string;
  status: StoreStatus;
  notes?: string;
  created_at: string;
  store?: StoreInfo;
}

export interface SaveUserStoreInput {
  amap_poi_id?: string;
  name: string;
  city?: string;
  address?: string;
  cuisine?: string;
  rating?: string;
  cost?: string;
  latitude?: number;
  longitude?: number;
  notes?: string;
  dishes?: StoreDish[];
}

export interface CreateUserRecipeInput {
  name: string;
  description?: string;
  category: string;
  difficulty: number;
  servings: number;
  ingredients: Array<{
    name: string;
    text_quantity: string;
  }>;
  steps: Array<{
    step: number;
    description: string;
  }>;
  additional_notes?: string[];
}

export function formatDistance(meters?: number): string {
  if (meters == null || Number.isNaN(meters) || meters < 0) {
    return '';
  }
  if (meters < 1000) {
    return `${Math.round(meters)}m`;
  }
  return `${(meters / 1000).toFixed(1)}km`;
}

export async function suggestStores(params: {
  q?: string;
  city?: string;
  lat?: number;
  lng?: number;
}): Promise<SuggestStoresResponse> {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.city) query.set('city', params.city);
  if (params.lat != null && params.lng != null) {
    query.set('lat', String(params.lat));
    query.set('lng', String(params.lng));
  }
  return request<SuggestStoresResponse>(`/stores/suggest?${query.toString()}`);
}

export async function listUserStores(
  status?: StoreStatus
): Promise<UserStoreItem[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : '';
  const res = await request<{ items: UserStoreItem[] }>(`/user/stores${query}`);
  return res.items || [];
}

export async function saveUserStore(
  payload: SaveUserStoreInput
): Promise<UserStoreItem> {
  return request<UserStoreItem>('/user/stores', {
    method: 'POST',
    data: payload,
  });
}

export async function updateUserStore(
  storeId: string,
  payload: { status?: StoreStatus; notes?: string }
): Promise<UserStoreItem> {
  return request<UserStoreItem>(`/user/stores/${storeId}`, {
    method: 'PATCH',
    data: payload,
  });
}

export async function removeUserStore(storeId: string): Promise<void> {
  await request<void>(`/user/stores/${storeId}`, {
    method: 'DELETE',
  });
}

export async function upsertStoreDish(
  storeId: string,
  dish: { name: string; recipe_id?: string }
): Promise<StoreInfo> {
  return request<StoreInfo>(`/stores/${storeId}/dishes`, {
    method: 'POST',
    data: dish,
  });
}

export async function createUserRecipe(
  payload: CreateUserRecipeInput
): Promise<RecipeDetail> {
  return request<RecipeDetail>('/user/recipes', {
    method: 'POST',
    data: payload,
  });
}
