const environment = import.meta.env;
const communityPhotoPath = environment.VITE_COMMUNITY_PHOTO_PATH?.trim();
const communityPhotoAlt = environment.VITE_COMMUNITY_PHOTO_ALT?.trim();

export const institutionalInfo = {
  displayName: environment.VITE_ORGANIZATION_NAME?.trim() || 'Paróquia Santa Dulce dos Pobres',
  legalName: environment.VITE_ORGANIZATION_LEGAL_NAME?.trim() || '',
  taxId: environment.VITE_ORGANIZATION_TAX_ID?.trim() || '',
  email: environment.VITE_CONTACT_EMAIL?.trim() || '',
  phone: environment.VITE_CONTACT_PHONE?.trim() || '',
  address: environment.VITE_CONTACT_ADDRESS?.trim() || '',
  communityPhoto: communityPhotoAlt && /^\/community\/[a-z0-9_-]+\.(avif|jpe?g|png|webp)$/i.test(communityPhotoPath || '')
    ? { src: communityPhotoPath, alt: communityPhotoAlt }
    : null,
};
