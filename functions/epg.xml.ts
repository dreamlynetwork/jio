import { handleEpgXmlRequest, type PagesContext } from "./_lib/workerApp.ts";

export function onRequestGet(context: PagesContext): Promise<Response> {
  return handleEpgXmlRequest(context);
}
