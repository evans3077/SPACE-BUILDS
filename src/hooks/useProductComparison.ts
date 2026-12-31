import React from 'react';
import type { Product } from '../types';

/**
 * Manages side-by-side product comparison tray state (capped at 4 products).
 */
export function useProductComparison(maxItems = 4) {
  const [comparedProducts, setComparedProducts] = React.useState<Product[]>([]);
  const [compareLimitNotice, setCompareLimitNotice] = React.useState<string>('');
  const [compareModalOpen, setCompareModalOpen] = React.useState<boolean>(false);

  const handleToggleCompare = React.useCallback(
    (product: Product) => {
      setCompareLimitNotice('');
      setComparedProducts((prev) => {
        if (prev.some((p) => p.sku === product.sku)) {
          return prev.filter((p) => p.sku !== product.sku);
        }
        if (prev.length >= maxItems) {
          setCompareLimitNotice(`Max ${maxItems} items in comparison. Remove one to add another.`);
          return prev;
        }
        return [...prev, product];
      });
    },
    [maxItems]
  );

  const handleRemoveCompare = React.useCallback((sku: string) => {
    setCompareLimitNotice('');
    setComparedProducts((prev) => prev.filter((p) => p.sku !== sku));
  }, []);

  const handleClearCompare = React.useCallback(() => {
    setCompareLimitNotice('');
    setComparedProducts([]);
  }, []);

  return {
    comparedProducts,
    compareLimitNotice,
    compareModalOpen,
    setCompareModalOpen,
    handleToggleCompare,
    handleRemoveCompare,
    handleClearCompare,
  };
}
