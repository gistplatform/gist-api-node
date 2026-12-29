import { createPostsResources } from "../resources/posts/index.js";
import type { PostsResources } from "../resources/posts/index.js";
import type { Transport } from "../transport.js";

export type * from "../resources/posts/index.js";

export function createResources(transport: Transport): PostsResources {
  return createPostsResources(transport);
}
