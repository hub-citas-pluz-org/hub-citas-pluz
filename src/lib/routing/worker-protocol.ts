/* Mensajes entre la aplicación y el Web Worker del motor de rutas. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WorkerArgs = any[];

export interface WorkerRequest {
  id: number;
  fn: 'optimize' | 'baseline' | 'alternatives' | 'directions' | 'setSpots';
  args: WorkerArgs;
}

export interface WorkerResponse {
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
}
