export interface ApiErrorBody {
  code: string;
  message: string;
  details?: { field: string; message: string }[];
  requestId: string | null;
}

export interface GatewayHealth {
  status: 'ok';
}
