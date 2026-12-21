import { useSyncExternalStore } from 'react';
import { BrandLogo } from './BrandLogo';
import { companyLogo, companyLogosRevision, subscribeCompanyLogos } from '../branding/companyLogos';

/** The issuing company's logo, or the default brand when it has none. */
export function CompanyLogo({ companyId, ruc, name, className = '' }: { companyId?: string; ruc?: string; name?: string; className?: string }) {
  useSyncExternalStore(subscribeCompanyLogos, companyLogosRevision, companyLogosRevision);
  const logo = companyLogo({ id: companyId, ruc });
  if (!logo) return <BrandLogo variant="compact" className={className} />;
  return <img data-custom-logo="" src={logo} alt={name ? `Logo de ${name}` : 'Logo de la empresa'} decoding="async" draggable={false} className={`block shrink-0 object-contain ${className}`} />;
}
