import { AsyncLocalStorage } from "node:async_hooks";

export interface WorkerInvocationContext {
  env: Record<string, unknown>;
  request: Request;
}

const workerStorage = new AsyncLocalStorage<WorkerInvocationContext>();

export function runWithWorkerContext<T>(
  ctx: WorkerInvocationContext,
  fn: () => Promise<T>
): Promise<T> {
  return workerStorage.run(ctx, fn);
}

export function getWorkerContext(): WorkerInvocationContext | undefined {
  return workerStorage.getStore();
}
