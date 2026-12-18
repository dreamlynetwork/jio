import { handleApiRequest, type PagesContext } from "../_lib/workerApp.ts";

export function onRequest(context: PagesContext): Promise<Response> {
  return handleApiRequest(context);
}
