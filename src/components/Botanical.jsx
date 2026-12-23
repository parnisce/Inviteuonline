// Decorative leafy sprig used as a corner accent.
export default function Botanical({ className = '', flip = false }) {
  return (
    <svg viewBox="0 0 120 200" className={className} style={flip ? { transform: 'scaleX(-1)' } : undefined} fill="none" aria-hidden="true">
      <path d="M60 195C58 140 66 80 92 10" stroke="#6E8F6A" strokeWidth="1.6" strokeLinecap="round" />
      {[[62,160,-1],[64,132,1],[68,104,-1],[75,76,1],[82,48,-1],[88,26,1]].map(([x,y,d],i)=>(
        <path key={i} d={`M${x} ${y} Q${x + d * 50} ${y - 10} ${x + d * 44} ${y - 44} Q${x + d * 8} ${y - 34} ${x} ${y}Z`} fill="#8FAE88" fillOpacity={0.55} stroke="#6E8F6A" strokeWidth="1" />
      ))}
      <circle cx="30" cy="70" r="5" fill="#F8F5EE" stroke="#C5A15B" /><circle cx="22" cy="104" r="4" fill="#F8F5EE" stroke="#C5A15B" />
    </svg>
  )
}
