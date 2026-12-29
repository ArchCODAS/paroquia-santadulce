-- Add the initial categories without changing existing or archived categories.
INSERT IGNORE INTO `IntentCategory` (`id`, `name`, `slug`, `active`, `createdAt`, `updatedAt`) VALUES
  (UUID(), 'Ação de graças', 'acao-de-gracas', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  (UUID(), 'Aniversário natalício', 'aniversario-natalicio', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  (UUID(), 'Aniversário de casamento', 'aniversario-de-casamento', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  (UUID(), 'Pela saúde', 'pela-saude', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  (UUID(), 'Pelos falecidos', 'pelos-falecidos', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  (UUID(), 'Intenções particulares', 'intencoes-particulares', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  (UUID(), 'Pelas famílias', 'pelas-familias', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  (UUID(), 'Outras intenções', 'outras-intencoes', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));
