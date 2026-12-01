export const staffRoles = { ADMIN: 'Administrador', SECRETARY: 'Secretaria' };

const auditNames = {
  AGENDA_CREATED: 'Evento criado',
  AGENDA_UPDATED: 'Evento atualizado',
  AGENDA_DELETED: 'Evento excluído',
  COMMUNITY_CREATED: 'Comunidade cadastrada',
  COMMUNITY_UPDATED: 'Comunidade atualizada',
  DONATION_APPROVED: 'Pagamento confirmado',
  DONATION_CANCELLED: 'Contribuição cancelada',
  STAFF_CREATED: 'Acesso criado',
  STAFF_DELETED: 'Acesso excluído',
  STAFF_PASSWORD_CHANGED: 'Senha da equipe alterada',
  STAFF_PROFILE_UPDATED: 'Perfil da equipe atualizado',
  MEMBER_DELETED: 'Conta de fiel excluída',
  MEMBER_PASSWORD_CHANGED: 'Senha de fiel alterada',
  MEMBER_PROFILE_UPDATED: 'Perfil de fiel atualizado',
  ADMIN_CREATED: 'Acesso administrativo criado',
  ADMIN_DELETED: 'Acesso administrativo excluído',
  ADMIN_PASSWORD_CHANGED: 'Senha administrativa alterada',
  ADMIN_PROFILE_UPDATED: 'Perfil administrativo atualizado',
};

export const auditLabel = (action) => auditNames[action] || action;
