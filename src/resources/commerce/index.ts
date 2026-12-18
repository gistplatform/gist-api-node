import { Page } from "../../page.js";
import type { Transport } from "../../transport.js";
import { mergeAttributes, path, requireId, unwrap } from "../../helpers.js";

export type EcommerceId = string | number;

export type EcommerceStoreStatus = "connected" | "disconnected";

export interface EcommerceStore {
  store_id: string;
  name: string;
  domain: string;
  platform: "custom" | "woocommerce" | "shopify";
  currency_code: string | null;
  status: EcommerceStoreStatus | null;
  abandon_cart_interval: number | null;
  contact_tags: string | null;
  [key: string]: unknown;
}

export interface EcommerceStoreAttributes {
  domain?: string;
  name?: string;
  currency_code?: string;
  status?: EcommerceStoreStatus;
  abandon_cart_interval?: number;
  contact_tags?: string;
  [key: string]: unknown;
}

export interface EcommerceStoreCreateParams extends EcommerceStoreAttributes {
  domain: string;
  currency_code: string;
}

export type EcommerceStoreUpdateParams = EcommerceStoreAttributes;

export interface EcommerceStores {
  list(): Promise<Page<EcommerceStore>>;
  find(storeId: EcommerceId): Promise<EcommerceStore>;
  create(attrs: EcommerceStoreCreateParams): Promise<EcommerceStore>;
  update(
    storeId: EcommerceId,
    attrs: EcommerceStoreUpdateParams,
  ): Promise<EcommerceStore>;
}

export interface EcommerceCustomerAddress {
  address1?: string;
  address2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  phone?: string;
  [key: string]: unknown;
}

export interface EcommerceCustomer {
  customer_id: string;
  email_address: string;
  first_name: string | null;
  last_name: string | null;
  billing_address: EcommerceCustomerAddress | null;
  shipping_address: EcommerceCustomerAddress | null;
  [key: string]: unknown;
}

export interface EcommerceCustomerAttributes {
  customer_id?: string;
  email_address?: string;
  first_name?: string;
  last_name?: string;
  billing_address?: EcommerceCustomerAddress;
  shipping_address?: EcommerceCustomerAddress;
  [key: string]: unknown;
}

export interface EcommerceCustomerCreateParams extends EcommerceCustomerAttributes {
  customer_id: string;
  email_address: string;
}

export type EcommerceCustomerUpdateParams = EcommerceCustomerAttributes;

export interface EcommerceCustomers {
  find(storeId: EcommerceId, id: EcommerceId): Promise<EcommerceCustomer>;
  create(
    storeId: EcommerceId,
    attrs: EcommerceCustomerCreateParams,
  ): Promise<EcommerceCustomer>;
  update(
    storeId: EcommerceId,
    id: EcommerceId,
    attrs: EcommerceCustomerUpdateParams,
  ): Promise<EcommerceCustomer>;
}

export type EcommerceFinancialStatus =
  | "pending"
  | "on-hold"
  | "partially_paid"
  | "paid"
  | "partially_refunded"
  | "refunded"
  | "cancelled"
  | "failed";

export interface EcommerceOrderAddress {
  first_name?: string;
  last_name?: string;
  company?: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  country?: string;
  state?: string;
  email?: string;
  postcode?: string;
  phone?: string;
  company_name?: string;
  [key: string]: unknown;
}

export interface EcommerceLineItem {
  product_id: EcommerceId;
  product_variant_id?: EcommerceId | null;
  quantity: number;
  price: number;
  [key: string]: unknown;
}

export interface EcommerceOrder {
  order_id: string;
  currency_code: string;
  financial_status: EcommerceFinancialStatus | null;
  fulfillment_status: string | null;
  order_total: number | string;
  discount_total: number | string | null;
  tax_total: number | string | null;
  shipping_total: number | string | null;
  refund_total: number | string | null;
  order_url: string | null;
  tracking_number: string | null;
  tracking_carrier: string | null;
  tracking_url: string | null;
  payment_method: string | null;
  billing_address: EcommerceOrderAddress | null;
  shipping_address: EcommerceOrderAddress | null;
  customer: EcommerceCustomer;
  processed_at: string;
  updated_at: string | null;
  cancelled_at: string | null;
  line_items: EcommerceLineItem[];
  [key: string]: unknown;
}

export interface EcommerceOrderAttributes {
  order_id?: string;
  customer_id?: string;
  currency_code?: string;
  order_total?: number;
  processed_at?: string;
  line_items?: EcommerceLineItem[];
  financial_status?: EcommerceFinancialStatus;
  fulfillment_status?: string;
  discount_total?: number;
  tax_total?: number;
  shipping_total?: number;
  refund_total?: number;
  order_url?: string;
  tracking_number?: string;
  tracking_carrier?: string;
  tracking_url?: string;
  landing_site?: string;
  payment_method?: string;
  updated_at?: string;
  cancelled_at?: string;
  billing_address?: EcommerceOrderAddress;
  shipping_address?: EcommerceOrderAddress;
  [key: string]: unknown;
}

export interface EcommerceOrderCreateParams extends EcommerceOrderAttributes {
  order_id: string;
  customer_id: string;
  currency_code: string;
  order_total: number;
  processed_at: string;
  line_items: EcommerceLineItem[];
}

export interface EcommerceOrderUpdateParams extends EcommerceOrderAttributes {
  customer_id?: never;
  line_items: EcommerceLineItem[];
}

export interface EcommerceOrders {
  create(
    storeId: EcommerceId,
    attrs: EcommerceOrderCreateParams,
  ): Promise<EcommerceOrder>;
  update(
    storeId: EcommerceId,
    id: EcommerceId,
    attrs: EcommerceOrderUpdateParams,
  ): Promise<EcommerceOrder>;
}

export interface EcommerceCategory {
  category_id: string;
  name: string;
  [key: string]: unknown;
}

export interface EcommerceCategoryAttributes {
  category_id?: string;
  name?: string;
  [key: string]: unknown;
}

export interface EcommerceCategoryCreateParams
  extends EcommerceCategoryAttributes {
  category_id: string;
  name: string;
}

export type EcommerceCategoryUpdateParams = EcommerceCategoryAttributes;

export interface EcommerceCategories {
  find(storeId: EcommerceId, id: EcommerceId): Promise<EcommerceCategory>;
  create(
    storeId: EcommerceId,
    attrs: EcommerceCategoryCreateParams,
  ): Promise<EcommerceCategory>;
  update(
    storeId: EcommerceId,
    id: EcommerceId,
    attrs: EcommerceCategoryUpdateParams,
  ): Promise<EcommerceCategory>;
}

export interface EcommerceCart {
  customer: EcommerceCustomer;
  checkout_url: string | null;
  currency_code: string;
  order_total: number | string;
  discount_total: number | string | null;
  tax_total: number | string | null;
  created_at: string | null;
  updated_at: string | null;
  line_items: EcommerceLineItem[];
  [key: string]: unknown;
}

export interface EcommerceCartCreateParams {
  line_items: EcommerceLineItem[];
  order_total: number;
  currency_code?: string;
  discount_total?: number;
  tax_total?: number;
  checkout_url?: string;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

export interface EcommerceCarts {
  create(
    storeId: EcommerceId,
    customerId: EcommerceId,
    attrs: EcommerceCartCreateParams,
  ): Promise<EcommerceCart>;
  delete(storeId: EcommerceId, customerId: EcommerceId): Promise<EcommerceCart>;
}

export interface EcommerceProduct {
  product_id: string;
  title: string;
  description: string | null;
  product_url: string | null;
  vendor: string | null;
  image_url: string | null;
  price: number | string | null;
  sku: string | null;
  inventory_quantity: number | null;
  backorders: string | null;
  product_published_at: string | null;
  categories: EcommerceCategory[];
  [key: string]: unknown;
}

export interface EcommerceProductAttributes {
  product_id?: string;
  title?: string;
  description?: string;
  product_url?: string;
  vendor?: string;
  image_url?: string;
  sku?: string;
  backorders?: string;
  price?: string | number;
  inventory_quantity?: number;
  product_published_at?: number;
  categories?: string[];
  [key: string]: unknown;
}

export interface EcommerceProductCreateParams extends EcommerceProductAttributes {
  product_id: string;
  title: string;
}

export type EcommerceProductUpdateParams = EcommerceProductAttributes;

export interface EcommerceProducts {
  find(storeId: EcommerceId, id: EcommerceId): Promise<EcommerceProduct>;
  create(
    storeId: EcommerceId,
    attrs: EcommerceProductCreateParams,
  ): Promise<EcommerceProduct>;
  update(
    storeId: EcommerceId,
    id: EcommerceId,
    attrs: EcommerceProductUpdateParams,
  ): Promise<EcommerceProduct>;
}

export interface EcommerceProductVariant {
  product_id: string;
  product_variant_id: string;
  title: string;
  description: string | null;
  product_url: string | null;
  vendor: string | null;
  image_url: string | null;
  price: number | string | null;
  sku: string | null;
  inventory_quantity: number | null;
  backorders: string | null;
  [key: string]: unknown;
}

export interface EcommerceProductVariantAttributes {
  product_variant_id?: string;
  product_id?: string;
  title?: string;
  description?: string;
  product_url?: string;
  vendor?: string;
  image_url?: string;
  sku?: string;
  backorders?: string;
  price?: string | number;
  inventory_quantity?: number;
  [key: string]: unknown;
}

export interface EcommerceProductVariantCreateParams
  extends EcommerceProductVariantAttributes {
  product_variant_id: string;
  title: string;
}

export type EcommerceProductVariantUpdateParams =
  EcommerceProductVariantAttributes;

export interface EcommerceVariants {
  find(
    storeId: EcommerceId,
    productId: EcommerceId,
    id: EcommerceId,
  ): Promise<EcommerceProductVariant>;
  create(
    storeId: EcommerceId,
    productId: EcommerceId,
    attrs: EcommerceProductVariantCreateParams,
  ): Promise<EcommerceProductVariant>;
  update(
    storeId: EcommerceId,
    productId: EcommerceId,
    id: EcommerceId,
    attrs: EcommerceProductVariantUpdateParams,
  ): Promise<EcommerceProductVariant>;
}

function storePath(storeId: unknown, ...segments: Array<string | number>): string {
  return path(
    "ecommerce",
    "stores",
    requireId(storeId, "store_id"),
    ...segments,
  );
}

function storeRecordPath(
  storeId: unknown,
  collection: string,
  id: unknown,
): string {
  const store = requireId(storeId, "store_id");
  return path("ecommerce", "stores", store, collection, requireId(id));
}

function productVariantsPath(storeId: unknown, productId: unknown): string {
  const store = requireId(storeId, "store_id");
  const product = requireId(productId, "product_id");
  return path("ecommerce", "stores", store, "products", product, "variants");
}

function productVariantPath(
  storeId: unknown,
  productId: unknown,
  id: unknown,
): string {
  const store = requireId(storeId, "store_id");
  const product = requireId(productId, "product_id");
  return path(
    "ecommerce",
    "stores",
    store,
    "products",
    product,
    "variants",
    requireId(id),
  );
}

function customerCartPath(storeId: unknown, customerId: unknown): string {
  const store = requireId(storeId, "store_id");
  const customer = requireId(customerId, "customer_id");
  return path("ecommerce", "stores", store, "customers", customer, "cart");
}

export function createCommerceResources(transport: Transport): {
  readonly stores: EcommerceStores;
  readonly customers: EcommerceCustomers;
  readonly orders: EcommerceOrders;
  readonly products: EcommerceProducts;
  readonly variants: EcommerceVariants;
  readonly categories: EcommerceCategories;
  readonly carts: EcommerceCarts;
} {
  const stores: EcommerceStores = {
    async list() {
      const body = await transport.request("GET", "/ecommerce/stores", {
        expect: "ecommerce_stores",
      });
      return new Page<EcommerceStore>(transport, body, "ecommerce_stores");
    },

    async find(storeId) {
      const body = await transport.request("GET", storePath(storeId), {
        expect: "ecommerce_store",
      });
      return unwrap(body, "ecommerce_store") as EcommerceStore;
    },

    async create(attrs) {
      const body = await transport.request("POST", "/ecommerce/stores", {
        body: mergeAttributes(attrs),
        expect: "ecommerce_store",
      });
      return unwrap(body, "ecommerce_store") as EcommerceStore;
    },

    async update(storeId, attrs) {
      const body = await transport.request("PATCH", storePath(storeId), {
        body: mergeAttributes(attrs),
        expect: "ecommerce_store",
      });
      return unwrap(body, "ecommerce_store") as EcommerceStore;
    },
  };

  const customers: EcommerceCustomers = {
    async find(storeId, id) {
      const body = await transport.request(
        "GET",
        storeRecordPath(storeId, "customers", id),
        { expect: "ecommerce_customer" },
      );
      return unwrap(body, "ecommerce_customer") as EcommerceCustomer;
    },

    async create(storeId, attrs) {
      const body = await transport.request(
        "POST",
        storePath(storeId, "customers"),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_customer",
        },
      );
      return unwrap(body, "ecommerce_customer") as EcommerceCustomer;
    },

    async update(storeId, id, attrs) {
      const body = await transport.request(
        "PATCH",
        storeRecordPath(storeId, "customers", id),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_customer",
        },
      );
      return unwrap(body, "ecommerce_customer") as EcommerceCustomer;
    },
  };

  const orders: EcommerceOrders = {
    async create(storeId, attrs) {
      const body = await transport.request(
        "POST",
        storePath(storeId, "orders"),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_order",
        },
      );
      return unwrap(body, "ecommerce_order") as EcommerceOrder;
    },

    async update(storeId, id, attrs) {
      const body = await transport.request(
        "PATCH",
        storeRecordPath(storeId, "orders", id),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_order",
        },
      );
      return unwrap(body, "ecommerce_order") as EcommerceOrder;
    },
  };

  const products: EcommerceProducts = {
    async find(storeId, id) {
      const body = await transport.request(
        "GET",
        storeRecordPath(storeId, "products", id),
        { expect: "ecommerce_product" },
      );
      return unwrap(body, "ecommerce_product") as EcommerceProduct;
    },

    async create(storeId, attrs) {
      const body = await transport.request(
        "POST",
        storePath(storeId, "products"),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_product",
        },
      );
      return unwrap(body, "ecommerce_product") as EcommerceProduct;
    },

    async update(storeId, id, attrs) {
      const body = await transport.request(
        "PATCH",
        storeRecordPath(storeId, "products", id),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_product",
        },
      );
      return unwrap(body, "ecommerce_product") as EcommerceProduct;
    },
  };

  const variants: EcommerceVariants = {
    async find(storeId, productId, id) {
      const body = await transport.request(
        "GET",
        productVariantPath(storeId, productId, id),
        { expect: "ecommerce_product_variant" },
      );
      return unwrap(body, "ecommerce_product_variant") as EcommerceProductVariant;
    },

    async create(storeId, productId, attrs) {
      const body = await transport.request(
        "POST",
        productVariantsPath(storeId, productId),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_product_variant",
        },
      );
      return unwrap(body, "ecommerce_product_variant") as EcommerceProductVariant;
    },

    async update(storeId, productId, id, attrs) {
      const body = await transport.request(
        "PATCH",
        productVariantPath(storeId, productId, id),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_product_variant",
        },
      );
      return unwrap(body, "ecommerce_product_variant") as EcommerceProductVariant;
    },
  };

  const categories: EcommerceCategories = {
    async find(storeId, id) {
      const body = await transport.request(
        "GET",
        storeRecordPath(storeId, "categories", id),
        { expect: "ecommerce_category" },
      );
      return unwrap(body, "ecommerce_category") as EcommerceCategory;
    },

    async create(storeId, attrs) {
      const body = await transport.request(
        "POST",
        storePath(storeId, "categories"),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_category",
        },
      );
      return unwrap(body, "ecommerce_category") as EcommerceCategory;
    },

    async update(storeId, id, attrs) {
      const body = await transport.request(
        "PATCH",
        storeRecordPath(storeId, "categories", id),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_category",
        },
      );
      return unwrap(body, "ecommerce_category") as EcommerceCategory;
    },
  };

  const carts: EcommerceCarts = {
    async create(storeId, customerId, attrs) {
      const body = await transport.request(
        "POST",
        customerCartPath(storeId, customerId),
        {
          body: mergeAttributes(attrs),
          expect: "ecommerce_cart",
        },
      );
      return unwrap(body, "ecommerce_cart") as EcommerceCart;
    },

    async delete(storeId, customerId) {
      const body = await transport.request(
        "DELETE",
        customerCartPath(storeId, customerId),
        { expect: "ecommerce_cart" },
      );
      return unwrap(body, "ecommerce_cart") as EcommerceCart;
    },
  };

  return {
    stores,
    customers,
    orders,
    products,
    variants,
    categories,
    carts,
  };
}
