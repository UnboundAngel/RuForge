/** Fluent UI System Icons `store_microsoft_24_regular` (MIT, Microsoft), panes in the Microsoft logo colors. */
const BAG_PATH =
  'M8 6V3.75C8 2.78 8.78 2 9.75 2h4.5c.97 0 1.75.78 1.75 1.75V6h5.25c.41 0 .75.34.75.75v11.5A2.75 2.75 0 0 1 19.25 21H4.75A2.75 2.75 0 0 1 2 18.25V6.75c0-.41.34-.75.75-.75zm1.5-2.25V6h5V3.75a.25.25 0 0 0-.25-.25h-4.5a.25.25 0 0 0-.25.25m-6 14.5c0 .69.56 1.25 1.25 1.25h14.5c.69 0 1.25-.56 1.25-1.25V7.5h-17z';

const PANES = [
  { d: 'M8 9.5h3.5V13H8z', fill: '#f25022' },
  { d: 'M12.5 9.5H16V13h-3.5z', fill: '#7fba00' },
  { d: 'M8 14h3.5v3.5H8z', fill: '#00a4ef' },
  { d: 'M12.5 14H16v3.5h-3.5z', fill: '#ffb900' },
];

export default function MicrosoftStoreIcon({ size = 18 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d={BAG_PATH} />
      {PANES.map((p) => (
        <path key={p.fill} fill={p.fill} d={p.d} />
      ))}
    </svg>
  );
}
