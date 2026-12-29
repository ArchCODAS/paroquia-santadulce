import { useState } from 'react';
import { parishClergy } from '../data/clergy';
import './parish-clergy.css';

function ClergyProfile({ person }) {
  const [failed, setFailed] = useState(false);
  return <article className="clergy-profile">
    {person.photo && !failed
      ? <img className="clergy-profile__photo" src={person.photo} alt={person.name ? `Foto de ${person.name}` : `Foto do ${person.role.toLowerCase()}`} onError={() => setFailed(true)} />
      : <div className="clergy-profile__placeholder">Foto ainda não disponibilizada</div>}
    <div className="clergy-profile__body">
      <p className="clergy-profile__role">{person.role}</p>
      <h2>{person.name || person.role}</h2>
      {person.description && <p>{person.description}</p>}
    </div>
  </article>;
}

export default function ParishClergy({ mainId }) {
  return <main className="clergy-page" id={mainId} tabIndex="-1">
    <div className="shell">
      <nav className="clergy-breadcrumb" aria-label="Localização no site"><a href="/">Início</a><span aria-hidden="true">/</span><span aria-current="page">Párocos</span></nav>
      <header className="clergy-heading"><h1>Pároco e diácono</h1><p>Conheça os ministros que servem à Paróquia Santa Dulce dos Pobres.</p></header>
      <div className="clergy-profiles">{parishClergy.map((person) => <ClergyProfile key={person.role} person={person} />)}</div>
    </div>
  </main>;
}
