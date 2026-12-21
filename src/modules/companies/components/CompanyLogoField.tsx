import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Button } from '../../../shared/components/Button';
import { companyLogoUrl } from '../../../shared/branding/useCompanyLogos';
import { apiErrorMessage } from '../../../shared/utils/apiError';
import { companyService } from '../services/companyService';
import { prepareLogo } from '../utils/prepareLogo';
import type { Company } from '../../../shared/types';

/** Upload, preview and remove the logo printed on this company's documents. */
export function CompanyLogoField({ company, heading = 'Logo de la empresa' }: { company: Company; heading?: string }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const done = (message: string) => { qc.invalidateQueries({ queryKey: ['companies'] }); toast.success(message); };
  const upload = useMutation({ mutationFn: (logo: string) => companyService.setLogo(company.id, logo), onSuccess: () => done('Logo actualizado'), onError: (error: unknown) => toast.error(apiErrorMessage(error, 'No se pudo guardar el logo')) });
  const remove = useMutation({ mutationFn: () => companyService.removeLogo(company.id), onSuccess: () => { setConfirmRemove(false); done('Logo quitado. Se usará el logo de Agromax'); }, onError: (error: unknown) => toast.error(apiErrorMessage(error, 'No se pudo quitar el logo')) });

  const choose = async (file?: File) => {
    if (!file) return;
    setPreparing(true);
    try { upload.mutate(await prepareLogo(file)); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'No se pudo leer la imagen'); }
    finally { setPreparing(false); if (input.current) input.current.value = ''; }
  };
  const busy = preparing || upload.isPending;

  return <section aria-labelledby={`logo-${company.id}`} className="rounded-xl border border-gray-200 bg-gray-50 p-4">
    <h3 id={`logo-${company.id}`} className="text-sm font-semibold text-gray-800">{heading}</h3>
    <p className="mt-0.5 text-xs text-gray-500">Aparece en boletas, facturas, notas de venta, cotizaciones y guías de remisión de este RUC.</p>
    <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex h-24 w-full items-center justify-center rounded-lg border border-dashed border-gray-300 bg-white p-2 sm:w-56">
        {company.logoUpdatedAt
          ? <img src={companyLogoUrl(company.id, company.logoUpdatedAt)} alt={`Logo de ${company.name}`} className="max-h-full max-w-full object-contain" />
          : <span className="text-center text-xs text-gray-400">Sin logo propio.<br />Se usa el de Agromax.</span>}
      </div>
      <div className="flex flex-col gap-2">
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id={`logo-file-${company.id}`} onChange={event => void choose(event.target.files?.[0])} />
        <Button type="button" variant="secondary" size="sm" icon={ImagePlus} loading={busy} loadingText="Guardando…" onClick={() => input.current?.click()}>{company.logoUpdatedAt ? 'Cambiar logo' : 'Subir logo'}</Button>
        {company.logoUpdatedAt && (confirmRemove
          ? <div className="flex gap-2"><Button type="button" variant="danger" size="sm" loading={remove.isPending} onClick={() => remove.mutate()}>Sí, quitar</Button><Button type="button" variant="ghost" size="sm" onClick={() => setConfirmRemove(false)}>Cancelar</Button></div>
          : <Button type="button" variant="danger-soft" size="sm" icon={Trash2} onClick={() => setConfirmRemove(true)}>Quitar logo</Button>)}
        <p className="text-[11px] text-gray-400">PNG con fondo transparente y formato horizontal se ve mejor.</p>
      </div>
    </div>
  </section>;
}
