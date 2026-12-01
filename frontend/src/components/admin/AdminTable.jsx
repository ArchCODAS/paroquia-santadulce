import './admin-operations.css';

export default function AdminTable({ label, columns, items, className = '', busy = false }) {
  return <div className={`table-wrap admin-table-wrap ${className}`} role="region" aria-label={label} aria-busy={busy} tabIndex="0">
    <table className="data-table admin-table" role="table">
      <thead role="rowgroup"><tr role="row">
        {columns.map(({ key, label, align }) => <th key={key} scope="col" role="columnheader" data-column={key} className={align ? `admin-cell--${align}` : undefined}>{label}</th>)}
      </tr></thead>
      <tbody role="rowgroup">{items.map((item) => <tr key={item.id} role="row">
        {columns.map(({ key, label, align, render }) => <td key={key} role="cell" data-column={key} className={align ? `admin-cell--${align}` : undefined}>
          <span className="admin-table__label" aria-hidden="true">{label}</span>
          <div className="admin-table__value">{render ? render(item) : item[key]}</div>
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}
