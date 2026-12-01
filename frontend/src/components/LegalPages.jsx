import InstitutionalDetails from './InstitutionalDetails';
import Icon from './ui/Icon';

const updated = '25 de outubro de 2026';

const pageTitles = {
  privacy: 'Política de Privacidade',
  terms: 'Termos de Uso',
  refund: 'Contribuições, cancelamentos e reembolsos',
  cookies: 'Cookies e preferências',
};

function PrivacyContent() {
  return <>
    <p>Esta página explica como o site trata dados pessoais. Os dados cadastrais e o canal institucional abaixo precisam ser preenchidos e validados pela entidade responsável antes da publicação definitiva.</p>
    <h2>Responsável pelo tratamento</h2>
    <InstitutionalDetails legal />
    <p>Use os canais institucionais acima para solicitações relacionadas à privacidade. A entidade deve indicar um canal de atendimento válido antes de disponibilizar o cadastro público.</p>
    <h2>Dados e finalidades</h2>
    <p>Tratamos nome, e-mail ou telefone, credenciais protegidas e registros de contribuições para cadastro, autenticação, confirmação de conta, atendimento e prestação de contas. Dados de agenda são públicos. O portal não solicita CPF nem endereço no cadastro atual.</p>
    <h2>Bases, compartilhamento e retenção</h2>
    <p>O tratamento pode se apoiar na execução de serviços solicitados, cumprimento de obrigações legais e regulatórias, exercício regular de direitos e, quando aplicável, consentimento. Códigos de confirmação são enviados pelo canal escolhido. Prestadores de hospedagem, banco de dados, e-mail ou SMS podem tratar dados sob instruções e medidas de segurança. Não há ferramentas de publicidade ou analytics configuradas nesta versão.</p>
    <p>Guardamos dados pelo tempo necessário às finalidades e obrigações aplicáveis. Registros financeiros podem ser mantidos pelo prazo legal mesmo após pedido de exclusão; os dados de contato são eliminados ou anonimizados quando possível.</p>
    <h2>Seus direitos</h2>
    <p>Você pode solicitar confirmação, acesso, correção, portabilidade quando aplicável, informação sobre compartilhamento, revogação de consentimento e eliminação nos casos previstos na LGPD. Use os canais institucionais desta página; pedidos podem exigir confirmação de identidade. Também é possível exportar ou solicitar exclusão da conta no Portal do fiel.</p>
    <h2>Segurança e mudanças</h2>
    <p>Adotamos controles técnicos e organizacionais proporcionais, sem prometer segurança absoluta. Em caso de incidente relevante, serão adotadas as providências legais cabíveis. Esta política pode ser atualizada; a versão vigente será publicada nesta página.</p>
  </>;
}

function TermsContent() {
  return <>
    <p>Ao usar o site, você concorda com estas condições. Confira os dados da entidade responsável na página de privacidade.</p>
    <h2>Uso do site</h2>
    <p>O site oferece informações comunitárias, agenda, acesso ao portal e instruções para contribuições voluntárias. Mantenha seus dados corretos, proteja sua senha e comunique usos indevidos. Não use o serviço para fraude, abuso ou violação de direitos.</p>
    <h2>Contribuições</h2>
    <p>Contribuições são voluntárias. A tela informa a chave Pix disponível; o registro no site não confirma o pagamento. A confirmação depende da conferência administrativa. Verifique o destinatário no aplicativo bancário antes de concluir a transferência.</p>
    <h2>Disponibilidade e conteúdo</h2>
    <p>Agenda e informações podem mudar e devem ser confirmadas com a secretaria em caso de dúvida. O serviço pode ficar temporariamente indisponível para manutenção. Nada nestes termos limita direitos assegurados pela legislação brasileira.</p>
    <h2>Contato e foro</h2>
    <InstitutionalDetails />
    <p>Aplicam-se as leis brasileiras, respeitadas as regras legais de competência do consumidor.</p>
  </>;
}

function RefundContent() {
  return <>
    <p>As contribuições são voluntárias e processadas diretamente por transferência Pix, sem cobrança automática ou recorrência criada pelo site.</p>
    <h2>Pagamento incorreto ou duplicado</h2>
    <p>Se transferiu valor por engano, em duplicidade ou para destinatário incorreto, contate a secretaria com data, valor e comprovante, ocultando informações bancárias que não sejam necessárias. A secretaria analisará o caso e orientará a devolução quando cabível. A solicitação não garante reembolso automático: serão consideradas a confirmação do recebimento, as circunstâncias e as obrigações legais.</p>
    <h2>Prazo e canal</h2>
    <p>Solicite atendimento pelos canais institucionais abaixo. Não envie senha, código de autenticação ou dados completos de cartão. Como o site não processa pagamentos nem emite comprovantes fiscais automaticamente, confirme recibos e informações diretamente com a secretaria.</p>
    <InstitutionalDetails />
  </>;
}

function CookieContent() {
  return <>
    <p>Esta versão usa armazenamento local estritamente necessário para manter a sessão autenticada e salvar sua escolha sobre este aviso. Não carregamos analytics, publicidade ou rastreadores de terceiros.</p>
    <h2>Controle</h2>
    <p>Você pode aceitar ou recusar cookies não essenciais no aviso. Como não há cookies não essenciais ativos, a escolha não altera a funcionalidade atual. Você pode limpar o armazenamento do navegador a qualquer momento; isso encerrará sua sessão.</p>
    <p>Para rever sua escolha, use o botão “Preferências de cookies” no rodapé.</p>
  </>;
}

const pageContent = {
  privacy: PrivacyContent,
  terms: TermsContent,
  refund: RefundContent,
  cookies: CookieContent,
};

export default function LegalPages({ page, onBack }) {
  const Content = pageContent[page] || PrivacyContent;
  return <main className="legal-page" id="legal-main" tabIndex="-1">
    <div className="shell legal-content">
      <button className="public-arrow-link public-back-link" type="button" onClick={onBack}><Icon name="arrowRight" size={17} />Voltar ao site</button>
      <header className="public-legal-heading">
        <h1>{pageTitles[page] || pageTitles.privacy}</h1>
        <p>Atualizado em {updated}</p>
      </header>
      <article className="public-legal-copy"><Content /></article>
    </div>
  </main>;
}
