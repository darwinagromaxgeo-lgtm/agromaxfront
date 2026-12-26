import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import { companyLogo } from '../../../shared/branding/companyLogos';
import logo from '../../../shared/branding/logoData';
import { pdfBrandFooter } from '../../../shared/branding/pdfBrand';
import { documentColors } from '../../../shared/branding/theme';
import type { Company } from '../../../shared/types';
import type { CommercialCatalogRow } from './commercialCatalog';

pdfMake.addVirtualFileSystem(pdfFonts.vfs || pdfFonts.pdfMake?.vfs || pdfFonts);

interface Options {
  company: Company;
  branchName: string;
  rows: CommercialCatalogRow[];
  date: string;
  tierName?: string;
  includeImages: boolean;
}

async function loadThumbnail(url: string): Promise<string | undefined> {
  try {
    const target = new URL(url, window.location.origin);
    if (target.protocol !== 'https:' && target.origin !== window.location.origin) return;
    const response = await fetch(target, { signal: AbortSignal.timeout(6_000), credentials: 'omit' });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) return;
    const bitmap = await createImageBitmap(await response.blob());
    try {
      const scale = Math.min(1, 160 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) return;
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.78);
    } finally { bitmap.close(); }
  } catch { return undefined; }
}

const priceFormat = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

export function buildCommercialCatalogPdf(options: Options, images: Map<string, string> = new Map()) {
  const { company, branchName, rows, date, tierName, includeImages } = options;
  const colors = documentColors();
  const head = (text: string, alignment = 'left') => ({ text, bold: true, fillColor: colors.main, color: '#ffffff', alignment });
  return {
    info: { title: 'Catálogo de productos', author: company.name },
    pageSize: 'A4',
    pageMargins: [32, 30, 32, 45],
    defaultStyle: { fontSize: 9, color: '#1e293b' },
    footer: (page: number, pages: number) => pdfBrandFooter(page, pages, 32),
    content: [
      { columns: [
        { image: companyLogo(company) || logo, width: 105, fit: [105, 60] },
        { stack: [
          { text: 'Catálogo de productos', fontSize: 20, bold: true, color: colors.dark },
          { text: company.name, fontSize: 11, bold: true, margin: [0, 3, 0, 2] },
          { text: `${branchName} · ${date}`, color: '#475569' },
        ], alignment: 'right' },
      ], margin: [0, 0, 0, 18] },
      ...(tierName ? [{ text: `Lista ${tierName} · Precios en soles`, fontSize: 10, bold: true, color: colors.dark, margin: [0, 0, 0, 8] }] : []),
      { layout: 'lightHorizontalLines', table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: [...(includeImages ? [42] : []), '*', 105, 75, ...(tierName ? [65] : [])],
        body: [
          [...(includeImages ? [head('Foto')] : []), head('Producto'), head('Categoría'), head('Presentación'), ...(tierName ? [head('Precio', 'right')] : [])],
          ...rows.map(row => {
            const image = row.imageUrl && images.get(row.imageUrl);
            return [
              ...(includeImages ? [image ? { image, fit: [40, 38], alignment: 'center' } : { text: '' }] : []),
              { text: row.name, bold: true, margin: [0, 4, 0, 4] },
              { text: row.category, margin: [0, 4, 0, 4] },
              { text: row.presentation || row.unit || '—', margin: [0, 4, 0, 4] },
              ...(tierName ? [{ text: row.price !== undefined ? priceFormat.format(row.price) : 'Consultar', alignment: 'right', margin: [0, 4, 0, 4] }] : []),
            ];
          }),
        ],
      } },
    ],
  };
}

export async function downloadCommercialCatalogPdf(options: Options) {
  const images = new Map<string, string>();
  const urls = options.includeImages ? [...new Set(options.rows.flatMap(row => row.imageUrl ? [row.imageUrl] : []))] : [];
  for (let index = 0; index < urls.length; index += 6) {
    await Promise.all(urls.slice(index, index + 6).map(async url => {
      const image = await loadThumbnail(url);
      if (image) images.set(url, image);
    }));
  }
  await pdfMake.createPdf(buildCommercialCatalogPdf(options, images)).download('catalogo_productos_agromax.pdf');
  return urls.length - images.size;
}
