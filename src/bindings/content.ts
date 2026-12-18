import type { Transport } from "../transport.js";

export interface Articles {}
export interface Collections {}
export interface Assets {}
export interface NewsCenters {}
export interface NewsItems {}

export interface ContentResources {
  readonly articles: Articles;
  readonly collections: Collections;
  readonly assets: Assets;
  readonly newsCenters: NewsCenters;
  readonly newsItems: NewsItems;
}

export function createResources(_transport: Transport): ContentResources {
  return {} as ContentResources;
}
