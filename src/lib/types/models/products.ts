import type { BaseUIDModel, UUID } from "./base-model";

export interface ProductsModel extends BaseUIDModel {
  name: string;
  description: string;
  price: number;
  sku: string;
  stock: number;
  category: string;
  image: UUID;
  meta: Record<string, any>;
  service: boolean;
}
