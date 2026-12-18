import { createContentResources } from "../resources/content/index.js";
import type { ContentResources } from "../resources/content/index.js";
import type { Transport } from "../transport.js";

export type * from "../resources/content/index.js";

export function createResources(transport: Transport): ContentResources {
  return createContentResources(transport);
}
