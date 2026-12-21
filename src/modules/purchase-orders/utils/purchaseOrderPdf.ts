import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import type { Company, PurchaseOrder } from '../../../shared/types';
import logo from '../../../shared/branding/logoData';
import { companyLogo } from '../../../shared/branding/companyLogos';
import { pdfBrandFooter } from '../../../shared/branding/pdfBrand';
import { documentColors } from '../../../shared/branding/theme';
import { numberToWords } from '../../quotes/utils/numberToWords';
import {
  PURCHASE_ORDER_CONDITIONS, PURCHASE_ORDER_STATUS, currencySymbol, formatOrderDate, paymentTermsLabel, addDaysToDate, toDateInput,
} from './purchaseOrderLabels';

(pdfMake as any).addVirtualFileSystem((pdfFonts as any).vfs || (pdfFonts as any).pdfMake?.vfs || pdfFonts);

const BORDER = '#94a3b8';
const TEXT = '#111827';
const MUTED = '#64748b';
const lines = {
  hLineColor: () => BORDER, vLineColor: () => BORDER, hLineWidth: () => 0.6, vLineWidth: () => 0.6,
  paddingTop: () => 3, paddingBottom: () => 3, paddingLeft: () => 4, paddingRight: () => 4,
};
const amount = (value: number) => (Number(value) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const quantity = (value: number) => value.toLocaleString('es-PE', { maximumFractionDigits: 3 });

export interface PurchaseOrderPdfParams {
  order: PurchaseOrder;
  company?: Pick<Company, 'id' | 'name' | 'ruc' | 'address' | 'phone'>;
}

export function buildPurchaseOrderPdf({ order, company }: PurchaseOrderPdfParams): any {
  const colors = documentColors();
  const symbol = currencySymbol(order.currency);
  const cancelled = order.status === 'CANCELLED';
  const sectionTitle = (text: string) => ({ text, bold: true, fontSize: 8, color: colors.dark, fillColor: colors.light, margin: [1, 1] });
  const info = (label: string, value?: string) => ({ stack: [
    { text: label, bold: true, fontSize: 7, color: MUTED, margin: [0, 0, 0, 1] },
    { text: value || '—', fontSize: 8, color: TEXT },
  ], margin: [2, 1] });
  const dueDate = order.paymentForm !== 'CONTADO' && order.creditDays ? addDaysToDate(toDateInput(order.issueDate), order.creditDays) : '';

  const itemRows: any[][] = order.items.map((item, index) => [
    { text: String(index + 1).padStart(2, '0'), alignment: 'center' },
    { text: quantity(item.quantity), alignment: 'right' },
    { text: (item.unit || 'UND').toUpperCase(), alignment: 'center' },
    { stack: [
      { text: item.productName, bold: true },
      ...(item.taxType !== 'GRAVADO' ? [{ text: item.taxType === 'EXONERADO' ? 'Exonerado de IGV' : 'Inafecto al IGV', fontSize: 6.5, color: MUTED }] : []),
    ] },
    { text: amount(order.priceIncludesIgv ? item.unitPriceConIgv : item.unitPriceSinIgv), alignment: 'right' },
    { text: amount(order.priceIncludesIgv ? item.total : item.subtotal), alignment: 'right' },
  ]);
  while (itemRows.length < 5) itemRows.push(Array.from({ length: 6 }, () => ({ text: ' ' })));

  const signature = (name: string | undefined, role: string) => ({ width: '*', stack: [
    { text: name || ' ', alignment: 'center', bold: true, fontSize: 8, margin: [0, 0, 0, 2] },
    { canvas: [{ type: 'line', x1: 30, y1: 0, x2: 230, y2: 0, lineWidth: 0.7, lineColor: BORDER }] },
    { text: role, alignment: 'center', fontSize: 7.5, color: MUTED, margin: [0, 3, 0, 0] },
  ] });

  return {
    info: { title: `ORDEN DE COMPRA ${order.orderNumber}`, author: company?.name || 'Agromax', subject: 'Orden de compra' },
    pageSize: 'A4', pageMargins: [28, 26, 28, 42], defaultStyle: { fontSize: 8, color: TEXT, lineHeight: 1.08 },
    footer: (page: number, pages: number) => { const footer = pdfBrandFooter(page, pages, 28); return { ...footer, columns: [footer.columns[0], { text: order.orderNumber, fontSize: 7, color: MUTED, margin: [8, 6, 0, 0] }, footer.columns[2]] }; },
    ...(cancelled ? { watermark: { text: 'ANULADA', color: '#dc2626', opacity: 0.12, bold: true } } : {}),
    content: [
      { columns: [
        { width: 120, image: companyLogo({ id: company?.id, ruc: company?.ruc }) || logo, fit: [120, 64], margin: [0, 6, 0, 0] },
        { width: '*', stack: [
          { text: (company?.name || 'Empresa').toUpperCase(), fontSize: 13, bold: true, margin: [0, 4, 0, 5] },
          ...(company?.address ? [{ text: `Dirección: ${company.address}`, margin: [0, 0, 0, 3] }] : []),
          ...(company?.phone ? [{ text: `Teléfono: ${company.phone}` }] : []),
        ] },
        { width: 180, table: { widths: ['*'], body: [
          [{ text: `R.U.C. ${company?.ruc || '—'}`, alignment: 'center', bold: true, fontSize: 10, margin: [0, 4, 0, 4] }],
          [{ text: 'ORDEN DE COMPRA', fillColor: colors.main, color: '#ffffff', alignment: 'center', bold: true, fontSize: 13, margin: [0, 4, 0, 4] }],
          [{ text: `N° ${order.orderNumber}`, alignment: 'center', bold: true, fontSize: 10.5, margin: [0, 4, 0, 1] }],
          [{ text: PURCHASE_ORDER_STATUS[order.status]?.label || order.status, alignment: 'center', fontSize: 7.5, color: cancelled ? '#b91c1c' : colors.dark, margin: [0, 0, 0, 3] }],
        ] }, layout: { ...lines, hLineColor: () => colors.main, vLineColor: () => colors.main } },
      ], columnGap: 10, margin: [0, 0, 0, 12] },
      ...(cancelled ? [{ text: `ORDEN ANULADA${order.cancelReason ? ` — ${order.cancelReason}` : ''}`, alignment: 'center', bold: true, color: '#b91c1c', margin: [0, 0, 0, 8] }] : []),
      { columns: [
        { width: '*', table: { widths: ['*'], body: [
          [sectionTitle('PROVEEDOR')],
          [{ stack: [
            { text: order.supplier, bold: true, fontSize: 9, margin: [0, 1, 0, 3] },
            { text: `RUC: ${order.supplierRuc || '—'}`, margin: [0, 0, 0, 2] },
            { text: `Contacto: ${order.supplierContact || '—'}`, margin: [0, 0, 0, 2] },
            { text: `Teléfono: ${order.supplierPhone || '—'}`, margin: [0, 0, 0, 2] },
            { text: `Correo: ${order.supplierEmail || '—'}` },
          ], margin: [2, 2] }],
        ] }, layout: lines },
        { width: '*', table: { widths: ['*'], body: [
          [sectionTitle('ENTREGA Y TRANSPORTE')],
          [{ stack: [
            { text: order.deliveryPlace || 'Lugar de entrega por coordinar', bold: true, fontSize: 9, margin: [0, 1, 0, 3] },
            { text: `Dirección: ${order.deliveryAddress || company?.address || 'Por coordinar'}`, margin: [0, 0, 0, 2] },
            { text: `Transporte: ${order.transport || 'Directo (a cargo del proveedor)'}`, margin: [0, 0, 0, 2] },
            ...(order.transportRuc ? [{ text: `RUC transportista: ${order.transportRuc}`, margin: [0, 0, 0, 2] }] : []),
            ...(order.transportAddress ? [{ text: `Dirección transportista: ${order.transportAddress}` }] : []),
          ], margin: [2, 2] }],
        ] }, layout: lines },
      ], columnGap: 10, margin: [0, 0, 0, 8] },
      { table: { widths: ['*', '*', '*', '*'], body: [
        [info('Fecha de emisión', formatOrderDate(order.issueDate)), info('Validez de cotización', order.quotationValidUntil ? formatOrderDate(order.quotationValidUntil) : undefined), info('Entrega esperada', order.expectedDeliveryDate ? formatOrderDate(order.expectedDeliveryDate) : undefined), info('Moneda', order.currency === 'USD' ? `Dólares (US$)${order.exchangeRate ? ` · T.C. ${order.exchangeRate.toFixed(3)}` : ''}` : 'Soles (S/)')],
        [info('Condición de pago', paymentTermsLabel(order)), info('Vencimiento estimado', dueDate ? formatOrderDate(dueDate) : order.paymentForm === 'CONTADO' ? 'Al contado' : undefined), info('Precios', order.priceIncludesIgv ? 'Incluyen IGV' : 'No incluyen IGV'), info('Solicitado por', order.requestedBy)],
      ] }, layout: lines },
      { text: 'PRODUCTOS SOLICITADOS', bold: true, fontSize: 9, color: colors.dark, margin: [0, 10, 0, 5] },
      { table: { headerRows: 1, dontBreakRows: true, widths: [24, 44, 40, '*', 62, 70], body: [
        ['ÍTEM', 'CANT.', 'UNIDAD', 'DESCRIPCIÓN', `P. UNIT. (${symbol})`, `IMPORTE (${symbol})`].map(text => ({ text, fillColor: colors.main, color: '#ffffff', bold: true, alignment: 'center', fontSize: 7.5 })),
        ...itemRows,
      ] }, layout: { ...lines, paddingTop: () => 4, paddingBottom: () => 4 } },
      { text: order.priceIncludesIgv ? 'Precios unitarios con IGV incluido. El IGV solo se aplica a productos gravados.' : 'Precios unitarios sin IGV. El IGV (18%) se suma a los productos gravados.', fontSize: 7, color: MUTED, margin: [0, 4, 0, 0] },
      { columns: [
        { width: '*', stack: [
          { text: [{ text: 'SON: ', bold: true }, { text: numberToWords(order.total, order.currency) }], fontSize: 8, margin: [0, 2, 0, 8] },
          ...(order.notes ? [
            { text: 'OBSERVACIONES', bold: true, fontSize: 8, color: colors.dark, margin: [0, 0, 0, 3] },
            { text: order.notes, fontSize: 7.5 },
          ] : []),
        ] },
        { width: 190, table: { widths: ['*', 24, 70], body: [
          ['Subtotal (base)', order.subtotal, false], ['I.G.V. (18%)', order.igv, false], ['TOTAL', order.total, true],
        ].map(([name, value, final]) => [
          { text: name as string, fillColor: colors.light, bold: true, alignment: 'right', fontSize: final ? 9.5 : 8, margin: [2, final ? 4 : 2, 2, final ? 4 : 2] },
          { text: symbol, alignment: 'center', bold: !!final, margin: [0, final ? 4 : 2, 0, 0] },
          { text: amount(value as number), alignment: 'right', bold: !!final, fontSize: final ? 10.5 : 8, margin: [0, final ? 4 : 2, 0, 0] },
        ]) }, layout: lines },
      ], columnGap: 12, margin: [0, 8, 0, 0] },
      { stack: [
        { text: 'CONDICIONES DE ENTREGA', bold: true, fontSize: 8, color: colors.dark, margin: [0, 0, 0, 4] },
        ...PURCHASE_ORDER_CONDITIONS.map((condition, index) => ({ text: `${index + 1}. ${condition}`, fontSize: 7.5, margin: [0, 0, 0, 2] })),
      ], margin: [0, 14, 0, 0] },
      { stack: [{ columns: [signature(order.requestedBy, 'Solicitado por'), signature(order.approvedByName, 'Aprobado por')] }], margin: [0, 44, 0, 0], unbreakable: true },
    ],
  };
}

export function downloadPurchaseOrderPdf(params: PurchaseOrderPdfParams) {
  return pdfMake.createPdf(buildPurchaseOrderPdf(params)).download(`${params.order.orderNumber}.pdf`);
}
