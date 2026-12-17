export function formatPrice(price: number): string {
  return price < 10 ? price.toFixed(4) : price.toFixed(2);
}
