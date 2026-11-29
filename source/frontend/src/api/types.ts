export interface ApiErrorBody {
  code: string;
  message: string;
  details?: { field: string; message: string }[];
  requestId: string | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
