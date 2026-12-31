import React, { useEffect, useState } from 'react'
import './loading.css'

const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i))
const phase = (p, start, end) => Math.min(1, Math.max(0, (p - start) / (end - start)))
const ease = (t) => t * t * (3 - 2 * t)
function Sprout({ p }) {
  const growth = ease(phase(p, 10, 66)),
    bloom = ease(phase(p, 54, 96))
  const y = 260 - 155 * growth
  return (
    <svg className="sprout" aria-hidden="true" viewBox="0 0 320 316">
      <defs>
        <linearGradient id="goldleaf" x2=".3" y2="1">
          <stop stopColor="#d4e596" />
          <stop offset=".52" stopColor="#82a74a" />
          <stop offset="1" stopColor="#495f24" />
        </linearGradient>
        <linearGradient id="kernel">
          <stop stopColor="#915b39" />
          <stop offset=".6" stopColor="#e3ae6e" />
          <stop offset="1" stopColor="#815331" />
        </linearGradient>
        <radialGradient id="rosePetal" cy=".99" r="1">
          <stop stopColor="#a12946" />
          <stop offset=".64" stopColor="#ee8c9e" />
          <stop offset=".94" stopColor="#ffc8c1" />
          <stop offset="1" stopColor="#fff2df" />
        </radialGradient>
      </defs>
      <circle
        cx="160"
        cy="153"
        r="138"
        stroke="#fff8d488"
        strokeWidth=".8"
        fill="none"
        pathLength="100"
        strokeDasharray={p + ' 100'}
        transform="rotate(-90 160 153)"
      />
      <circle cx="160" cy="153" r="144" stroke="#fff9dd66" strokeWidth=".65" fill="none" />
      <path
        d={`M160 263 Q136 ${(y + 260) / 2} 160 ${y}`}
        stroke="url(#goldleaf)"
        strokeWidth="4"
        fill="none"
      />
      {[-1, 1].map((side, i) => {
        const scale = ease(phase(p, 26 + i * 12, 55 + i * 12))
        return (
          <g key={side}>
            <g transform={`translate(150 ${225 - i * 31}) scale(${side * scale} ${scale})`}>
              <path d="M0 0 Q13 -48 66 -38 Q32 7 0 0" fill="url(#goldleaf)" />
              <path d="M0 0 Q25 -29 66 -38 Q32 7 0 0" fill="#779636" />
              <path
                d="M0 0 Q25 -29 61 -37 M24 -22L26 -32 M36 -28L48 -26"
                stroke="#f6f8ac"
                strokeWidth=".8"
                fill="none"
              />
            </g>
            <path
              transform={`translate(160 264) scale(${side} 1) rotate(${60 * ease(phase(p, 9, 32))})`}
              d="M0 0 C-16 0 -14 -20 0 -31Z"
              fill="url(#kernel)"
            />
          </g>
        )
      })}
      <g transform={`translate(160 ${y}) scale(${bloom})`}>
        {repeat(6, (i) => (
          <g
            key={i}
            transform={`rotate(${i * 23 + bloom * 18}) scale(${(1 - i * 0.126) * ease(phase(p, 54 + i * 4.4, 76 + i * 4.6))})`}
          >
            {repeat(9, (j) => (
              <path
                key={j}
                transform={`rotate(${40 * j}) scale(1 ${0.93 + 0.06 * Math.sin(i * 21 + j * 32)})`}
                d="M0 4C-27 -21 -39 -57 -25 -64 Q-15 -78 -6 -70 Q4 -75 10 -69 Q42 -76 22 -35 Q12 -10 0 4"
                fill="url(#rosePetal)"
                stroke="#952d4666"
                strokeWidth=".8"
              />
            ))}
          </g>
        ))}
        {repeat(25, (i) => (
          <circle
            key={i}
            cx={Math.cos(i * 2.4) * Math.sqrt(i) * 2}
            cy={Math.sin(i * 2.4) * Math.sqrt(i) * 2}
            r="1.5"
            fill="#ffe5a3"
          />
        ))}
      </g>
      <ellipse
        cx="160"
        cy={y}
        rx={10 * (1 - bloom)}
        ry={19 * (1 - bloom)}
        fill="url(#goldleaf)"
        opacity={ease(phase(p, 18, 42))}
      />
    </svg>
  )
}

export default function Loading({ progress, finish }) {
  const [p, set] = useState(0)
  useEffect(() => {
    let id,
      last = performance.now()
    const frame = (now) => {
      const delta = Math.min(65, now - last)
      last = now
      set((v) => Math.min(progress, v + delta / 27))
      id = requestAnimationFrame(frame)
    }
    id = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(id)
  }, [progress])
  useEffect(() => {
    if (p === 100) {
      const id = setTimeout(() => finish(false), 850)
      return () => clearTimeout(id)
    }
  }, [p, finish])
  return (
    <div
      className={'cover growing' + (progress === 100 ? ' ready' : '') + (p === 100 ? ' reveal' : '')}
    >
      <div aria-hidden="true">
        {repeat(19, (i) => (
          <i
            className="drifting"
            key={i}
            style={{
              left: ((i * 47) % 100) + '%',
              animationDelay: -i * 1.73 + 's',
              animationDuration: 6 + (i % 6) + 's',
            }}
          />
        ))}
      </div>
      <div className="growth">
        <Sprout p={p} />
        <h2>Growing a little world just for you...</h2>
        <div
          className="meter"
          role="progressbar"
          aria-label="Growing the garden"
          aria-valuenow={Math.floor(p)}
        >
          <div className="track">
            <div style={{ width: p + '%' }}>
              <span />
            </div>
          </div>
          <b>{Math.floor(p)}%</b>
        </div>
      </div>
    </div>
  )
}
