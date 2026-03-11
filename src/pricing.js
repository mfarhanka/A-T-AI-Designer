const PRINT_TYPES = {
  matte: { label: "Matte", unitPrice: 1.5 },
  glossy: { label: "Glossy", unitPrice: 1.8 },
  pvc: { label: "PVC", unitPrice: 2.7 }
};

const parseQty = (value) => {
  const qty = Number.parseInt(value, 10);
  return Number.isNaN(qty) || qty <= 0 ? null : qty;
};

export const getPrintTypeOptions = () => {
  return Object.entries(PRINT_TYPES)
    .map(([key, item]) => `${key} (${item.label} - $${item.unitPrice.toFixed(2)}/pcs)`)
    .join("\n");
};

export const getPrintTypeKeys = () => Object.keys(PRINT_TYPES);

export const quoteBusinessCardPrint = ({ printType, quantity }) => {
  const type = PRINT_TYPES[printType?.toLowerCase()];
  const qty = parseQty(quantity);

  if (!type) {
    return {
      ok: false,
      message: "Unknown print type. Use /types to see available options."
    };
  }

  if (!qty) {
    return {
      ok: false,
      message: "Quantity must be a positive whole number."
    };
  }

  const subtotal = qty * type.unitPrice;

  return {
    ok: true,
    printType: type.label,
    unitPrice: type.unitPrice,
    quantity: qty,
    subtotal
  };
};
