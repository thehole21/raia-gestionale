export type FicProduct = {
 id: number;
 code?: string;
 name?: string;
 description?: string;
 measure?: string;
 category?: string;
 net_price?: number;
 gross_price?: number;
 default_vat?: {id: number};
};

export function productLine(product: FicProduct) {
 return {
  product_id: product.id,
  code: product.code || '',
  name: product.name || product.code || '',
  description: product.description || '',
  measure: product.measure || '',
  category: product.category || '',
  net_price: product.net_price,
  gross_price: product.gross_price,
  vat: product.default_vat ? {id: product.default_vat.id} : undefined,
 };
}
