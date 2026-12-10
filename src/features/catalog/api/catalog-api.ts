import { apiClient } from "@/shared/api/client";

export type ProductStatus = "ACTIVE" | "OUT_OF_STOCK" | "INACTIVE";

export interface ProductVariant {
  id: string;
  sku: string;
  name: string;
  price: number;
}

export interface OptionItem {
  id: string;
  name: string;
  extraPrice: number;
}

export interface OptionGroup {
  id: string;
  name: string;
  required: boolean;
  multiSelect: boolean;
  items: OptionItem[];
}

export interface Category {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  productCount: number;
}

export interface Product {
  id: string;
  productCode: string;
  name: string;
  categoryId: string;
  categoryName: string;
  vatRate: 0 | 5 | 8 | 10;
  kdsStation: string;
  status: ProductStatus;
  variants: ProductVariant[];
  optionGroups: OptionGroup[];
}

export interface ProductFilterParams {
  keyword?: string;
  categoryId?: string;
  status?: ProductStatus;
}

export function listCategories(): Promise<Category[]> {
  return apiClient<Category[]>("/api/v1/categories");
}

export function createCategory(body: { code: string; name: string; sortOrder?: number }): Promise<Category> {
  return apiClient<Category>("/api/v1/categories", { method: "POST", body });
}

export function deleteCategory(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/categories/${id}`, { method: "DELETE" });
}

export function listProducts(params?: ProductFilterParams): Promise<Product[]> {
  return apiClient<Product[]>("/api/v1/products", {
    params: params as Record<string, string | number | boolean | undefined>,
  });
}

export function createProduct(body: Omit<Product, "id" | "categoryName">): Promise<Product> {
  return apiClient<Product>("/api/v1/products", { method: "POST", body });
}

export function updateProduct(id: string, body: Omit<Product, "id" | "categoryName">): Promise<Product> {
  return apiClient<Product>(`/api/v1/products/${id}`, { method: "PUT", body });
}

export function updateProductStatus(id: string, status: ProductStatus): Promise<Product> {
  return apiClient<Product>(`/api/v1/products/${id}/status`, { method: "PATCH", body: { status } });
}

export function deleteProduct(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/products/${id}`, { method: "DELETE" });
}
