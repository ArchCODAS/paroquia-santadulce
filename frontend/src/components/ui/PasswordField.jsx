import { useId, useState } from 'react';
import Icon from './Icon';
import './PasswordField.css';

export default function PasswordField({ label, ...inputProps }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return <div className="field password-field">
    <label htmlFor={id}>{label}</label>
    <div className="password-field__control">
      <input {...inputProps} id={id} type={visible ? 'text' : 'password'} />
      <button type="button" className="password-field__toggle" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
        aria-pressed={visible} onClick={() => setVisible((current) => !current)}>
        <Icon name={visible ? 'eyeOff' : 'eye'} size={20} />
      </button>
    </div>
  </div>;
}
