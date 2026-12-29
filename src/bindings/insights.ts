import { createInsightsResources } from "../resources/insights/index.js";
import type { InsightsResources } from "../resources/insights/index.js";
import type { Transport } from "../transport.js";

export type * from "../resources/insights/index.js";

export function createResources(transport: Transport): InsightsResources {
  return createInsightsResources(transport);
}
