import React, { useState, useMemo, useRef } from 'react'
import {
  Check,
  Link2,
  Hand,
  Heart,
  Sparkles,
  Bell,
  Flower2,
  Download,
  ArrowRight,
  ShoppingBasket,
} from 'lucide-react'
import flowers from './data/flowers.json'
import { outfits, crowns, ribbons, papers, gestures } from './room'
import './social.css'
function Palette({ options, value, onChange, label }) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="swatches">
        {options.map((color, i) => (
          <button
            type="button"
            key={color}
            aria-pressed={value === color}
            aria-label={label + ' ' + (i + 1)}
            onClick={() => onChange(color)}
            style={{ backgroundColor: color }}
          >
            {value === color && <Check size={16} />}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
export function Welcome({ Viewer, enter }) {
  const [name, rename] = useState(() => {
    try {
      return localStorage.getItem('garden.name') || ''
    } catch {
      return ''
    }
  })
  const [outfit, dress] = useState(outfits[0]),
    [crown, bloom] = useState(crowns[0])
  const portrait = useMemo(() => ({ user: { outfit, crown }, name: 'your gardener' }), [outfit, crown])
  return (
    <div className="cover backdrop entrance">
      <section role="dialog" aria-label="Welcome" className="welcome">
        <div className="portrait">
          <div className="halo" />
          <Viewer size={265} flower={portrait} interactive />
          <span>Drag to turn</span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            try {
              localStorage.setItem('garden.name', name.trim())
            } catch {}
            enter({ name: name.trim() || 'Daisy', outfit, crown })
          }}
        >
          <small>
            <Flower2 size={18} /> VIJAYLAKSHMI GARDEN
          </small>
          <h1>Welcome, gardener</h1>
          <label>
            Nickname
            <input
              autoFocus
              placeholder="Daisy"
              maxLength={20}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <Palette label="Outfit" options={outfits} value={outfit} onChange={dress} />
          <Palette label="Flower crown" options={crowns} value={crown} onChange={bloom} />
          <button className="primary">
            Enter garden <ArrowRight size={19} />
          </button>
        </form>
      </section>
    </div>
  )
}
export function SocialHUD({ room, offline, peers, emote }) {
  const [copied, set] = useState(false)
  async function copy() {
    try {
      await navigator.clipboard.writeText(room)
      set(true)
      setTimeout(() => set(false), 2200)
    } catch {
      window.prompt('Copy this garden link', room)
    }
  }
  return (
    <>
      <button
        className="invite"
        disabled={!room}
        onClick={copy}
        title={
          offline
            ? 'Playroom unavailable. Share between tabs in this browser.'
            : 'Invite friends to this garden'
        }
      >
        {copied ? <Check size={18} /> : <Link2 size={18} />}
        {copied
          ? 'Link copied'
          : !room
            ? 'Connecting…'
            : offline
              ? 'Copy local link'
              : 'Copy Invite Link'}
        {peers.length > 0 && <b>{1 + peers.length}</b>}
      </button>
      {offline && <div className="offline">Local tabs only</div>}
      <div className="emotes">
        {[Hand, Heart, Sparkles, Bell].map((Icon, i) => (
          <button
            key={i}
            title={gestures[i]}
            aria-label={gestures[i]}
            onClick={() => emote(gestures[i])}
          >
            <Icon size={21} />
          </button>
        ))}
      </div>
    </>
  )
}
function saveCard(source, note, paper) {
  const c = document.createElement('canvas'),
    d = c.getContext('2d')
  c.width = 1200
  c.height = 1500
  d.fillStyle = '#fffbf1'
  d.fillRect(0, 0, 1200, 1500)
  d.strokeStyle = '#ab8d59'
  d.lineWidth = 3
  d.strokeRect(52, 52, 1096, 1396)
  d.strokeRect(64, 64, 1072, 1372)
  d.fillStyle = paper === 'Blush' ? '#f5e7e5' : '#edf0df'
  d.beginPath()
  d.arc(600, 579, 442, 0, Math.PI * 2)
  d.fill()
  d.drawImage(source, 100, 65, 1000, 1000)
  d.textAlign = 'center'
  d.fillStyle = '#294635'
  d.font = '600 51px Fraunces, Georgia'
  const lines = ['']
  for (const ch of Array.from(note.trim() || 'Picked just for you')) {
    if (d.measureText(lines.at(-1) + ch).width > 940) lines.push('')
    lines[lines.length - 1] += ch
  }
  lines.forEach((line, i) =>
    d.fillText(line, 600, 1194 + (i - (lines.length - 1) / 2) * Math.min(61, 224 / lines.length), 940),
  )
  d.font = '800 26px Nunito'
  d.fillStyle = '#897247'
  d.fillText('✿   V I J A Y L A K S H M I   G A R D E N   ✿', 600, 1371)
  const a = document.createElement('a')
  a.download = 'garden-postcard.png'
  a.href = c.toDataURL()
  a.click()
}
export function Craft({ ids, Viewer, equip, current }) {
  const [chosen, select] = useState(current?.ids || ids.slice(0, 3)),
    [paper, wrap] = useState(current?.paper || papers[0]),
    [ribbon, tie] = useState(current?.ribbon || ribbons[0]),
    [note, write] = useState('')
  const preview = useRef()
  const design = useMemo(
    () => ({ ids: chosen, ribbon, paper, name: 'bouquet' }),
    [chosen, paper, ribbon],
  )
  const ready = chosen.length >= 3
  return (
    <div className="craft">
      <div>
        <small>THE FLORIST’S TABLE</small>
        <h1>Craft Bouquet</h1>
        <div ref={preview} className="arrangement">
          {chosen.length ? <Viewer flower={design} size={290} interactive /> : <Flower2 size={60} />}
        </div>
        <label>
          Postcard dedication
          <input
            maxLength={72}
            placeholder="Picked just for you"
            value={note}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <button
          disabled={!ready}
          className="link"
          onClick={() => saveCard(preview.current.querySelector('canvas'), note, paper)}
        >
          <Download size={16} /> Save Postcard
        </button>
      </div>
      <div>
        <h2>Choose 3–5 flowers</h2>
        <p>
          {ids.length < 3
            ? 'Inspect ' + (3 - ids.length) + ' more flowers to make your first bouquet.'
            : chosen.length + ' selected from your journal'}
        </p>
        <div className="stems">
          {ids.map((id) => {
            const f = flowers.find((v) => v.id === id),
              active = chosen.includes(id)
            return (
              <button
                title={f.name}
                aria-label={f.name}
                aria-pressed={active}
                disabled={!active && chosen.length === 5}
                key={id}
                onClick={() => select(active ? chosen.filter((v) => v !== id) : [...chosen, id])}
              >
                <Viewer flower={f} size={49} />
                {active && <Check size={15} />}
              </button>
            )
          })}
        </div>
        <Palette label="Ribbon" options={ribbons} value={ribbon} onChange={tie} />
        <fieldset>
          <legend>Wrapping paper</legend>
          <div className="papers">
            {papers.map((v) => (
              <button aria-pressed={paper === v} key={v} onClick={() => wrap(v)}>
                {v}
              </button>
            ))}
          </div>
        </fieldset>
        <button
          disabled={!ready}
          className="primary"
          onClick={() => equip({ ...design, place: 'hand' })}
        >
          <Hand size={18} />
          Hold bouquet
        </button>
        <button
          disabled={!ready}
          className="link"
          onClick={() => equip({ ...design, place: 'basket' })}
        >
          <ShoppingBasket size={18} />
          Place in bike basket
        </button>
      </div>
    </div>
  )
}
