import { handlePlaylistRequest, type PagesContext } from "./_lib/workerApp.ts";

export function onRequestGet(context: PagesContext): Promise<Response> {
  return handlePlaylistRequest(context);
}
