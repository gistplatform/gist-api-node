import { createRoadmapResources } from "../resources/roadmap/index.js";
import type { RoadmapResources } from "../resources/roadmap/index.js";
import type { Transport } from "../transport.js";

export type * from "../resources/roadmap/index.js";

export function createResources(transport: Transport): RoadmapResources {
  return createRoadmapResources(transport);
}
