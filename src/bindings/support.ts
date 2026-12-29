import { createSupportResources } from "../resources/support/index.js";
import type { SupportResources } from "../resources/support/index.js";
import type { Transport } from "../transport.js";

export type * from "../resources/support/index.js";

export function createResources(transport: Transport): SupportResources {
  return createSupportResources(transport);
}
