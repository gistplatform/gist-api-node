import type { Transport } from "../transport.js";
import { createCommerceResources } from "../resources/commerce/index.js";
import type {
  EcommerceCarts,
  EcommerceCategories,
  EcommerceCustomers,
  EcommerceOrders,
  EcommerceProducts,
  EcommerceStores,
  EcommerceVariants,
} from "../resources/commerce/index.js";

export type * from "../resources/commerce/index.js";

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

export function createResources(transport: Transport): CommerceResources {
  return { ecommerce: createCommerceResources(transport) };
}
