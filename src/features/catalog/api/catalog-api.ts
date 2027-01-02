import { apiClient } from "@/shared/api/client";

export type ProductStatus = "ACTIVE" | "OUT_OF_STOCK" | "INACTIVE";
export type CategoryStatus = "ACTIVE" | "INACTIVE";

export interface ProductVariantResponse {
  id: string;
  sizeCode: string;
  sizeName: string;
  basePrice: number;
  sortOrder: number;
  isActive: boolean;
}

export interface VariantRequest {
  sizeCode: string;
  sizeName: string;
  basePrice: number;
  sortOrder: number;
}

export interface CategoryResponse {
  id: string;
  tenantId: string;
  categoryCode: string;
  categoryName: string;
  description?: string | null;
  displayOrder: number;
  status: CategoryStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateCategoryRequest {
  categoryCode?: string;
  categoryName: string;
  description?: string;
  displayOrder?: number;
}

export interface UpdateCategoryRequest {
  categoryCode?: string;
  categoryName: string;
  description?: string;
  displayOrder?: number;
  status?: CategoryStatus;
}

export interface ProductResponse {
  id: string;
  tenantId: string;
  categoryId: string;
  categoryName: string;
  productCode: string;
  productName: string;
  price: number;
  unit: string;
  imageUrl?: string | null;
  variants: ProductVariantResponse[];
  isTopping: boolean;
  status: ProductStatus;
  isAvailable?: boolean;
  unavailableReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateProductRequest {
  categoryId: string;
  productCode?: string;
  productName: string;
  price: number;
  unit: string;
  imageUrl?: string;
  variants?: VariantRequest[];
  isTopping?: boolean;
  status?: ProductStatus;
}

export interface UpdateProductRequest {
  categoryId?: string;
  productCode?: string;
  productName: string;
  price: number;
  unit: string;
  imageUrl?: string;
  variants?: VariantRequest[];
  isTopping?: boolean;
  status?: ProductStatus;
}

export interface ProductFilterParams {
  categoryId?: string;
  isTopping?: boolean;
  status?: ProductStatus;
  branchId?: string;
}

export function listCategories(status?: CategoryStatus): Promise<CategoryResponse[]> {
  return apiClient<CategoryResponse[]>("/api/v1/categories", { params: { status } });
}

export function createCategory(body: CreateCategoryRequest): Promise<CategoryResponse> {
  return apiClient<CategoryResponse>("/api/v1/categories", { method: "POST", body });
}

export function updateCategory(id: string, body: UpdateCategoryRequest): Promise<CategoryResponse> {
  return apiClient<CategoryResponse>(`/api/v1/categories/${id}`, { method: "PUT", body });
}

export function deleteCategory(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/categories/${id}`, { method: "DELETE" });
}

export function listProducts(params?: ProductFilterParams): Promise<ProductResponse[]> {
  return apiClient<ProductResponse[]>("/api/v1/products", {
    params: params as Record<string, string | number | boolean | undefined>,
  });
}

export function createProduct(body: CreateProductRequest): Promise<ProductResponse> {
  return apiClient<ProductResponse>("/api/v1/products", { method: "POST", body });
}

export function updateProduct(id: string, body: UpdateProductRequest): Promise<ProductResponse> {
  return apiClient<ProductResponse>(`/api/v1/products/${id}`, { method: "PUT", body });
}

export function updateProductStatus(id: string, status: ProductStatus): Promise<ProductResponse> {
  return apiClient<ProductResponse>(`/api/v1/products/${id}/status`, { method: "PATCH", body: { status } });
}

export function deleteProduct(id: string): Promise<void> {
  return apiClient<void>(`/api/v1/products/${id}`, { method: "DELETE" });
}
