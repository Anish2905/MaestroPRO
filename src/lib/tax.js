// ── GST Tax Engine ──────────────────────────────────────────
// All calculations use integer paise — NO floating point arithmetic
// Quantities use ×1000 integer format (1.5 units = 1500)

const VALID_GST_RATES = [0, 5, 12, 18, 28];

/**
 * Determine supply type based on party state vs company state
 */
export function getSupplyType(partyState, companyState) {
  if (!partyState || !companyState) return 'Intra';
  return partyState.toLowerCase().trim() === companyState.toLowerCase().trim() ? 'Intra' : 'Inter';
}

/**
 * Calculate tax for one line item
 * @param {Object} params
 * @param {number} params.rateInPaise — per unit rate in paise
 * @param {number} params.qtyX1000 — quantity × 1000 (e.g. 1.5 units = 1500)
 * @param {'percent'|'flat'} params.discountType
 * @param {number} params.discountValue — percent (0–10000 basis pts) or paise
 * @param {number} params.gstRate — 0, 5, 12, 18, or 28
 * @param {'Intra'|'Inter'} params.supplyType
 */
export function calcLineItemTax({ rateInPaise, qtyX1000, discountType = 'percent', discountValue = 0, gstRate = 18, supplyType = 'Intra' }) {
  // Validate
  if (!VALID_GST_RATES.includes(gstRate)) {
    throw new Error(`Invalid GST rate: ${gstRate}. Must be one of ${VALID_GST_RATES.join(', ')}`);
  }
  if (qtyX1000 <= 0) {
    throw new Error('Quantity must be > 0');
  }

  // Gross amount = rate × qty (paise × qty/1000 = paise result)
  // We multiply paise × qtyX1000, then divide by 1000
  const grossAmount = Math.round((rateInPaise * qtyX1000) / 1000);

  // Discount
  let discountAmount = 0;
  if (discountType === 'percent' && discountValue > 0) {
    // discountValue is in percentage points (e.g. 10 = 10%)
    discountAmount = Math.round((grossAmount * discountValue) / 100);
  } else if (discountType === 'flat' && discountValue > 0) {
    discountAmount = discountValue; // already in paise
  }

  const taxableAmount = grossAmount - discountAmount;
  if (taxableAmount < 0) {
    throw new Error('Discount exceeds gross amount — taxable amount cannot be negative');
  }

  // Tax
  let cgst = 0, sgst = 0, igst = 0;
  if (supplyType === 'Intra') {
    const halfRate = gstRate / 2;
    cgst = Math.round((taxableAmount * halfRate) / 100);
    sgst = Math.round((taxableAmount * halfRate) / 100);
  } else {
    igst = Math.round((taxableAmount * gstRate) / 100);
  }

  const lineTotal = taxableAmount + cgst + sgst + igst;

  return {
    grossAmount,
    discountAmount,
    taxableAmount,
    cgst,
    sgst,
    igst,
    lineTotal
  };
}

/**
 * Calculate invoice totals from an array of line items
 */
export function calcInvoiceTotals(lineItems, supplyType) {
  let subtotal = 0, totalCgst = 0, totalSgst = 0, totalIgst = 0;

  const computed = lineItems.map(item => {
    const result = calcLineItemTax({
      rateInPaise: item.rate,
      qtyX1000: item.qty,
      discountType: item.discount_type || 'percent',
      discountValue: item.discount_value || 0,
      gstRate: item.gst_rate || 18,
      supplyType
    });

    subtotal += result.taxableAmount;
    totalCgst += result.cgst;
    totalSgst += result.sgst;
    totalIgst += result.igst;

    return { ...item, ...result };
  });

  const preRound = subtotal + totalCgst + totalSgst + totalIgst;
  const { roundOff, finalTotal } = applyRoundOff(preRound);

  return {
    lineItems: computed,
    subtotal,
    totalCgst,
    totalSgst,
    totalIgst,
    roundOff,
    totalAmount: finalTotal,
    amountInWords: amountInWords(finalTotal)
  };
}

/**
 * Round off to nearest rupee (100 paise)
 */
export function applyRoundOff(amountInPaise) {
  const rounded = Math.round(amountInPaise / 100) * 100;
  return {
    roundOff: rounded - amountInPaise,
    finalTotal: rounded
  };
}

/**
 * Group line items by HSN code for tax summary
 */
export function getHsnSummary(lineItems) {
  const map = {};
  for (const item of lineItems) {
    const hsn = item.hsn_code || 'NIL';
    if (!map[hsn]) {
      map[hsn] = {
        hsn_code: hsn,
        taxable_value: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        total_tax: 0,
        gst_rate: item.gst_rate || 0
      };
    }
    map[hsn].taxable_value += item.taxableAmount || item.taxable_amount || 0;
    map[hsn].cgst += item.cgst || item.cgst_amount || 0;
    map[hsn].sgst += item.sgst || item.sgst_amount || 0;
    map[hsn].igst += item.igst || item.igst_amount || 0;
  }

  return Object.values(map).map(row => ({
    ...row,
    total_tax: row.cgst + row.sgst + row.igst
  }));
}

// ── Amount In Words ─────────────────────────────────────────

const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
  'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function toWords(n) {
  if (n === 0) return '';
  if (n < 20) return ones[n];
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' and ' + toWords(n % 100) : '');
  if (n < 100000) return toWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + toWords(n % 1000) : '');
  if (n < 10000000) return toWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + toWords(n % 100000) : '');
  return toWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + toWords(n % 10000000) : '');
}

/**
 * Convert paise to Indian English words
 * e.g. 150000 paise → "Rupees One Thousand Five Hundred Only"
 */
export function amountInWords(paise) {
  if (paise === 0) return 'Rupees Zero Only';
  const rupees = Math.floor(Math.abs(paise) / 100);
  const paisePart = Math.abs(paise) % 100;
  let result = '';
  if (rupees > 0) result = 'Rupees ' + toWords(rupees);
  if (paisePart > 0) {
    if (rupees > 0) result += ' and ';
    result += toWords(paisePart) + ' Paise';
  }
  result += ' Only';
  if (paise < 0) result = 'Minus ' + result;
  return result;
}
