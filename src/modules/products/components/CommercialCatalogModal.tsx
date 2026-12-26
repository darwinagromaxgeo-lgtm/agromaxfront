import { useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../../shared/components/Button';
import { Modal } from '../../../shared/components/Modal';
import { SelectField } from '../../../shared/components/SelectField';
import type { Branch, Category, Company, PriceTier } from '../../../shared/types';
import { useInventoryCatalog } from '../hooks/useProducts';
import { commercialCatalogRows } from '../utils/commercialCatalog';

interface Props {
  branch: Branch;
  companies: Company[];
  categories: Category[];
  tiers: PriceTier[];
  initialSearch: string;
  onClose: () => void;
}

export function CommercialCatalogModal({ branch, companies, categories, tiers, initialSearch, onClose }: Props) {
  const catalog = useInventoryCatalog();
  const [companyId, setCompanyId] = useState(branch.defaultCompanyId ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [tierId, setTierId] = useState('');
  const [search, setSearch] = useState(initialSearch);
  const [includeImages, setIncludeImages] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const company = companies.find(item => item.id === companyId) ?? companies[0];
  const tier = tiers.find(item => item.id === tierId);
  const rows = commercialCatalogRows(catalog.data?.data ?? [], categories, {
    companyId: company?.id ?? '', branchId: branch.id, search, categoryId, tierId: tier?.id,
  });
  const close = () => { if (!downloading) onClose(); };
  const field = 'mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm';

  const download = async () => {
    if (!company || !rows.length) return;
    setDownloading(true);
    try {
      const { downloadCommercialCatalogPdf } = await import('../utils/commercialCatalogPdf');
      const missing = await downloadCommercialCatalogPdf({
        company, branchName: branch.name, rows, tierName: tier?.name, includeImages,
        date: new Date().toLocaleDateString('es-PE', { timeZone: 'America/Lima' }),
      });
      if (missing) toast(`El PDF se descargó. No se pudieron cargar ${missing} fotos.`);
      else toast.success('Catálogo PDF descargado');
    } catch { toast.error('No se pudo generar el catálogo PDF'); }
    finally { setDownloading(false); }
  };

  return (
    <Modal isOpen onClose={close} closeDisabled={downloading} title="Catálogo de productos"
      description={<p className="mt-1 text-sm text-gray-600">Sucursal {branch.name}</p>}
      footer={<div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={downloading} onClick={close}>Cerrar</Button>
        <Button icon={Download} loading={downloading} loadingText="Generando PDF…" onClick={() => void download()}
          disabled={!company || !rows.length || catalog.isError}>
          Descargar PDF
        </Button>
      </div>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-gray-700">Empresa
          <SelectField aria-label="Empresa del catálogo" value={company?.id ?? ''} disabled={downloading}
            onChange={event => setCompanyId(event.target.value)} className={field}>
            {!companies.length && <option value="">Sin empresas asignadas</option>}
            {companies.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectField>
        </label>
        <label className="text-sm font-medium text-gray-700">Precios
          <SelectField aria-label="Rango de precio del catálogo" value={tierId} disabled={downloading}
            onChange={event => setTierId(event.target.value)} className={field}>
            <option value="">Sin precios</option>
            {tiers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectField>
        </label>
        <label className="text-sm font-medium text-gray-700">Buscar producto
          <input type="search" value={search} disabled={downloading} onChange={event => setSearch(event.target.value)} className={field} />
        </label>
        <label className="text-sm font-medium text-gray-700">Categoría
          <SelectField aria-label="Categoría del catálogo" value={categoryId} disabled={downloading}
            onChange={event => setCategoryId(event.target.value)} className={field}>
            <option value="">Todas las categorías</option>
            {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </SelectField>
        </label>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={includeImages} disabled={downloading} onChange={event => setIncludeImages(event.target.checked)} />
        Incluir fotos de los productos
      </label>
      {catalog.isError ? <p role="alert" className="mt-3 text-sm text-red-700">No se pudo cargar el catálogo. <button type="button" onClick={() => void catalog.refetch()} className="font-semibold underline">Reintentar</button></p>
        : <p role="status" className="mt-3 text-sm text-gray-600">{catalog.isPending ? 'Cargando productos…' : `${rows.length} productos incluidos en el PDF.`}</p>}
    </Modal>
  );
}
