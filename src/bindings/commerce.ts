import type { Transport } from "../transport.js";

export interface EcommerceStores {}
export interface EcommerceCustomers {}
export interface EcommerceOrders {}
export interface EcommerceProducts {}
export interface EcommerceVariants {}
export interface EcommerceCategories {}
export interface EcommerceCarts {}

export interface Ecommerce {
  readonly stores: EcommerceStores;
  readonly customers: EcommerceCustomers;
  readonly orders: EcommerceOrders;
  readonly products: EcommerceProducts;
  readonly variants: EcommerceVariants;
  readonly categories: EcommerceCategories;
  readonly carts: EcommerceCarts;
}

export interface CommerceResources {
  readonly ecommerce: Ecommerce;
}

export function createResources(_transport: Transport): CommerceResources {
  return {} as CommerceResources;
}
