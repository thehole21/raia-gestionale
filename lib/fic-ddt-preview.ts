export type DdtItemsPreview = {
  items: {name: string; description: string; quantity: number | null; unit: string}[];
  remaining: number;
};

export function ddtItemsPreview(value: unknown): DdtItemsPreview | undefined {
  if (!Array.isArray(value)) return undefined;
  const text = (input: unknown, limit: number) => typeof input === 'string' ? input.trim().slice(0, limit) : '';
  return {
    items: value.slice(0, 4).map(row => {
      const item = row && typeof row === 'object' ? row as Record<string, unknown> : {};
      const rawQuantity = item.qty;
      const quantity = typeof rawQuantity === 'number' || typeof rawQuantity === 'string' && rawQuantity.trim()
        ? Number(rawQuantity) : NaN;
      const description = text(item.description, 240);
      const name = text(item.name, 140);
      return {
        name: name || description || 'Voce senza descrizione',
        description: name && description !== name ? description : '',
        quantity: Number.isFinite(quantity) ? quantity : null,
        unit: text(item.measure, 24),
      };
    }),
    remaining: Math.max(0, value.length - 4),
  };
}
