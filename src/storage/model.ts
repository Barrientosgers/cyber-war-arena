// Loading the trained Veteran model (public/models/veteran-agents.json) in the browser.
// Only fetched when Veteran mode is on, so Rookie visitors never download it.

import { parseVeteranModel } from '../sim/agents';
import type { VeteranModel } from '../sim/agents';

/** Fetch and validate the model. Returns null if the file is missing or not a valid model. */
export async function loadVeteranModel(
  fetcher: typeof fetch = fetch,
  baseUrl: string = import.meta.env.BASE_URL,
): Promise<VeteranModel | null> {
  try {
    const response = await fetcher(`${baseUrl}models/veteran-agents.json`);
    if (!response.ok) return null;
    return parseVeteranModel(await response.json());
  } catch {
    return null;
  }
}
