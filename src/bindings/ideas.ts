import { createIdeasResources } from "../resources/ideas/index.js";
import type { IdeasResources } from "../resources/ideas/index.js";
import type { Transport } from "../transport.js";

export type * from "../resources/ideas/index.js";

export function createResources(transport: Transport): IdeasResources {
  return createIdeasResources(transport);
}
