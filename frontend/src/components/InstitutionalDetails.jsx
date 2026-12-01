import { institutionalInfo } from '../lib/institutional-info';

const hasContact = Boolean(institutionalInfo.email || institutionalInfo.phone || institutionalInfo.address);

export default function InstitutionalDetails({ legal = false }) {
  return <>
    {legal && <p><strong>Entidade:</strong> {institutionalInfo.legalName || `${institutionalInfo.displayName} (razão social não informada)`}</p>}
    {institutionalInfo.taxId && <p><strong>CNPJ/CPF:</strong> {institutionalInfo.taxId}</p>}
    {institutionalInfo.address && <p><strong>Endereço:</strong> {institutionalInfo.address}</p>}
    {institutionalInfo.email && <p><strong>E-mail:</strong> <a href={`mailto:${institutionalInfo.email}`}>{institutionalInfo.email}</a></p>}
    {institutionalInfo.phone && <p><strong>Telefone:</strong> <a href={`tel:${institutionalInfo.phone.replace(/[^\d+]/g, '')}`}>{institutionalInfo.phone}</a></p>}
    {!hasContact && <p className="institutional-pending">{legal
      ? 'Os dados institucionais e o canal de atendimento precisam ser configurados pela paróquia antes da publicação.'
      : 'O contato institucional ainda não foi divulgado neste site.'}</p>}
  </>;
}
