export interface ApiResponse<T = unknown> {
  success?: boolean;
  message?: string;
  data: T;
  timestamp?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiErrorResponse {
  success?: false;
  statusCode: number;
  message: string;
  errorCode?: string;
  errors?: Record<string, string[]>;
  timestamp?: string;
}
