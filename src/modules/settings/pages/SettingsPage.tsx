import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronRight, FolderTree, GitBranch, Image, Landmark, Layers, Ruler, Search, Settings, Shield, Type } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PageHeader } from '../../../shared/components/PageHeader';
import { Button } from '../../../shared/components/Button';
import { Modal } from '../../../shared/components/Modal';
import { useCompanies } from '../../companies/hooks/useCompanies';
import { CompanyLogoField } from '../../companies/components/CompanyLogoField';
import { companyLogoUrl } from '../../../shared/branding/useCompanyLogos';
import { applyUiScale, currentUiScale, UI_SCALES, type UiScale } from '../../../shared/branding/uiScale';
import type { Company } from '../../../shared/types';
import { BrandColorRow } from '../components/BrandColorPicker';
import { PurchasePriceRoundingRow } from '../components/PurchasePriceRoundingRow';
import { SettingRow } from '../components/SettingRow';

type Entry = { to: string; label: string; description: string; icon: LucideIcon; keywords?: string };
type Group = { title: string; tone: string; entries: Entry[] };

const GROUPS: Group[] = [
  {
    title: 'Negocio',
    tone: 'bg-orange-50 text-orange-600',
    entries: [
      { to: '/companies', label: 'Empresas', description: 'RUC, datos fiscales y series', icon: Building2, keywords: 'ruc sunat factura boleta serie' },
      { to: '/branches', label: 'Sucursales', description: 'Tiendas y empresa por defecto', icon: GitBranch, keywords: 'tienda local direccion' },
      { to: '/settings/bank-accounts', label: 'Cuentas y billeteras', description: 'Bancos, Yape y Plin', icon: Landmark, keywords: 'banco yape plin cci pagos' },
    ],
  },
  {
    title: 'Accesos y personal',
    tone: 'bg-rose-50 text-rose-600',
    entries: [
      { to: '/users', label: 'Usuarios', description: 'Accesos, roles y sucursales', icon: Shield, keywords: 'personal vendedor contraseña rol permisos' },
    ],
  },
  {
    title: 'Catálogo',
    tone: 'bg-emerald-50 text-emerald-600',
    entries: [
      { to: '/categories', label: 'Categorías', description: 'Familias y subcategorías', icon: FolderTree, keywords: 'familia subcategoria' },
      { to: '/units', label: 'Unidades de medida', description: 'Litro, kilo, unidad, saco…', icon: Ruler, keywords: 'litro kilo saco unidad' },
      { to: '/price-tiers', label: 'Rangos de precio', description: 'Minorista, mayorista y por empresa', icon: Layers, keywords: 'precio mayorista minorista' },
    ],
  },
];

const APPEARANCE = {
  color: 'color del sistema tema apariencia barra botones',
  size: 'tamaño letra texto zoom agrandar apariencia',
  logos: 'logo logos empresa boleta factura guia apariencia imagen',
};

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** One place for everything that configures the system. */
export function SettingsPage() {
  const [query, setQuery] = useState('');
  const [logosOpen, setLogosOpen] = useState(false);
  const [scale, setScale] = useState<UiScale>(currentUiScale);
  const { data } = useCompanies();
  const companies: Company[] = (Array.isArray(data) ? data : []).filter((company: Company) => company.isActive);
  const withLogo = companies.filter((company) => company.logoUpdatedAt);

  const q = normalize(query.trim());
  const matches = (text: string) => !q || normalize(text).includes(q);
  const groups = GROUPS
    .map((group) => ({ ...group, entries: group.entries.filter((e) => matches(`${group.title} ${e.label} ${e.description} ${e.keywords || ''}`)) }))
    .filter((group) => group.entries.length > 0);
  const show = { color: matches(APPEARANCE.color), size: matches(APPEARANCE.size), logos: matches(APPEARANCE.logos) };
  const showRounding = matches('redondeo de precios de venta compras decimales soles precio exacto inferior superior');
  const nothing = groups.length === 0 && !show.color && !show.size && !show.logos && !showRounding;

  const chooseScale = (value: UiScale) => { setScale(value); applyUiScale(value); };

  return (
    <div className="space-y-4">
      <PageHeader title="Configuración" subtitle="Todo lo que ajusta el sistema, en un solo lugar." icon={Settings} />

      <label className="relative block">
        <span className="sr-only">Buscar ajuste</span>
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar ajuste… (ej. logo, usuarios, Yape)"
          className="h-12 w-full rounded-xl border border-gray-200 bg-white pl-11 pr-4 text-sm shadow-sm focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/30" />
      </label>

      {showRounding && <PurchasePriceRoundingRow />}

      {show.color && <BrandColorRow />}

      {show.size && (
        <SettingRow icon={Type} title="Tamaño de letra" description="Agranda el sistema solo en este dispositivo"
          control={
            <div role="radiogroup" aria-label="Tamaño de letra" className="inline-flex rounded-xl border border-gray-200 bg-gray-50 p-1">
              {UI_SCALES.map((value) => (
                <button key={value} type="button" role="radio" aria-checked={scale === value} onClick={() => chooseScale(value)}
                  className={`min-w-[64px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${scale === value ? 'bg-primary-600 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>
                  {value} %
                </button>
              ))}
            </div>
          }
        />
      )}

      {show.logos && (
        <SettingRow icon={Image} title="Logos" description="Boletas, facturas, guías, cotizaciones y menú · uno por empresa (RUC)"
          control={
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                {withLogo.slice(0, 3).map((company) => (
                  <span key={company.id} title={company.name} className="flex h-9 w-20 items-center justify-center rounded-lg border border-gray-200 bg-white p-1">
                    <img src={companyLogoUrl(company.id, company.logoUpdatedAt)} alt={`Logo de ${company.name}`} className="max-h-full max-w-full object-contain" />
                  </span>
                ))}
                {withLogo.length === 0 && <span className="text-xs text-gray-400">Sin logos propios</span>}
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={() => setLogosOpen(true)}>{withLogo.length ? 'Cambiar logos' : 'Subir logo'}</Button>
            </div>
          }
        />
      )}

      {groups.length > 0 && (
        <div className="grid items-start gap-4 pt-2 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => (
            <section key={group.title} aria-labelledby={`group-${group.title}`} className="overflow-hidden rounded-xl border border-gray-200 bg-white">
              <h2 id={`group-${group.title}`} className="border-b border-gray-100 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-gray-500">{group.title}</h2>
              <ul className="divide-y divide-gray-100">
                {group.entries.map(({ to, label, description, icon: Icon }) => (
                  <li key={to}>
                    <Link to={to} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-gray-50">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${group.tone}`}><Icon size={18} aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-gray-800">{label}</span>
                        <span className="block truncate text-xs text-gray-500">{description}</span>
                      </span>
                      <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-gray-500" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {nothing && <p className="rounded-xl border border-dashed border-gray-300 bg-white px-4 py-8 text-center text-sm text-gray-500">No encontramos “{query}”. Prueba con otra palabra.</p>}

      <Modal isOpen={logosOpen} onClose={() => setLogosOpen(false)} title="Logos de las empresas" size="lg"
        description="Cada empresa (RUC) imprime su logo en sus comprobantes. El de la primera empresa con logo también se muestra en el menú.">
        <div className="space-y-3">
          {companies.length === 0
            ? <p className="text-sm text-gray-500">No hay empresas activas. Créalas en <Link to="/companies" className="font-medium text-primary-700 underline">Empresas</Link>.</p>
            : companies.map((company) => <CompanyLogoField key={company.id} company={company} heading={`${company.name} · RUC ${company.ruc}`} />)}
        </div>
      </Modal>
    </div>
  );
}
