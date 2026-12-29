// Gli omini: matrici di pixel composte a strati (gambe, corpo, braccia, testa, capelli, accessorio) e tenute pronte.
import { onForget, picture } from './canvas.mjs'

export const SPRITE_W = 24,
  SPRITE_H = 32
/** Dove sta il punto fra i piedi dentro la figura. */
export const FOOT = { x: 12, y: 30 }
const INK = '#0b1211'

const HEAD = {
  down: [
    '..SSSSSSSS..',
    '.SSSSSSSSSS.',
    'SSSSSSSSSSSS',
    'SSSSSSSSSSSS',
    'SSSSSSSSSSSS',
    'SSSESSSSESSS',
    'SSSESSSSESSS',
    'SKSSSSSSSSKS',
    '.SSSSSSSSSS.',
    '..ssssssss..',
  ],
  right: [
    '..SSSSSSSS..',
    '.SSSSSSSSSS.',
    'SSSSSSSSSSSS',
    'SSSSSSSSSSSS',
    'SSSSSSSSSSSS',
    'SSSSSSSESSES',
    'SSSSSSSESSES',
    'SSSSSSKSSSSS',
    '.SSSSSSSSSS.',
    '..ssssssss..',
  ],
}
// `top` è la prima riga rispetto alla testa; `long` quanto scendono dietro
const HAIR = {
  short: {
    top: -2,
    long: 6,
    rows: [
      '....HHHHHH....',
      '..HHHHHHHHHH..',
      '.HHHHhHHHHHHH.',
      '.HHHhHHHHhHHH.',
      '.HHhHHHHhHHHH.',
      '.HH...HHH..HH.',
      '.H..........H.',
    ],
  },
  parted: {
    top: -2,
    long: 6,
    rows: [
      '...HHHHHHHH...',
      '..HHHHHHHhHH..',
      '.HHHHHHHhHHHH.',
      '.HHHHHHhHHHHH.',
      '.HHHHHHH..HHH.',
      '.HHHH......HH.',
      '.H..........H.',
    ],
  },
  long: {
    top: -2,
    long: 12,
    rows: [
      '...HHHHHHHH...',
      '..HHHHhHHHHH..',
      '.HHHHhHHHHHHH.',
      'HHHHhHHHHHhHHH',
      'HHHHH.hHHHHHHH',
      'HHH.....HH.HHH',
      'HHH........HHH',
      'HHH........HHH',
      'HHH........HHH',
      'HHH........HHH',
      'hHH........HHh',
      'hHH........HHh',
      '.hh........hh.',
    ],
  },
  bun: {
    top: -5,
    long: 6,
    rows: [
      '.....HHHH.....',
      '....HHHHHH....',
      '....hHHHHh....',
      '...HHHHHHHH...',
      '..HHHHHHHHHH..',
      '.HHHHHHHHHHHH.',
      '.HHHHhHHhHHHH.',
      '.HHH......HHH.',
      '.HH........HH.',
      '.H..........H.',
    ],
  },
  curly: {
    top: -3,
    long: 8,
    rows: [
      '...HH.HHH.HH..',
      '.HHHHHHHHHHHH.',
      'HHHhHHHhHHHhHH',
      'HHHHHhHHHHHHHH',
      'HhHHHHHHhHHHhH',
      'HHHHhHHHHHhHHH',
      'HHhH.HH.HH.HHH',
      'HHH........HHH',
      'hHH........HHh',
      '.HH........HH.',
    ],
  },
  spiky: {
    top: -4,
    long: 5,
    rows: [
      '..H...H...H...',
      '..HH.HHH.HHH..',
      '.HHHHHHHHHHHHH',
      '.HHHHHHHHHHHH.',
      '.HHHhHHHhHHHH.',
      '.HHhHHHhHHhHH.',
      '.HH.H..HH..HH.',
      '.H..........H.',
    ],
  },
  bob: {
    top: -2,
    long: 9,
    rows: [
      '...HHHHHHHH...',
      '..HHHHHHHHHH..',
      '.HHHHHHHHHHHH.',
      'HHHHHHHHHHHHHH',
      'HHHHHHHHHHHHHH',
      'HHHhHHhHHhHHHH',
      'HHH........HHH',
      'HHH........HHH',
      'HHH........HHH',
      '.HHh......hHH.',
    ],
  },
  cap: {
    top: -2,
    long: 6,
    rows: [
      '...AAAAAAAA...',
      '..AAAAAAAAAA..',
      '.AAAAAAAAAAAA.',
      '.AAAAAAAAAAAA.',
      '.aaaaaaaaaaaa.',
      '.HH........HH.',
      '.H..........H.',
    ],
  },
}
export const HAIRS = Object.keys(HAIR)
export const ACCESSORIES = ['glasses', 'headphones', 'beard', 'tie', 'scarf', 'band']
/** Il capo: uno solo, e si riconosce da lontano. */
export const BOSS_LOOK = {
  id: 'boss',
  shirt: '#96304a',
  hair: '#4a3020',
  skin: '#f2c9a5',
  pants: '#2b2836',
  style: 'parted',
  accessory: 'crown',
  accent: '#f0c64a',
}

/** Il fattorino delle automazioni. */
export const COURIER_LOOK = {
  id: 'courier',
  shirt: '#d9822b',
  hair: '#5a3a22',
  skin: '#e0ac7e',
  pants: '#3a4658',
  style: 'cap',
  accessory: '',
  accent: '#d9822b',
}

/** Il portinaio, che mette via i piani fermi. */
export const PORTER_LOOK = {
  id: 'porter',
  shirt: '#8a3f4b',
  hair: '#c9c4b8',
  skin: '#e6b48c',
  pants: '#2f3440',
  style: 'cap',
  accessory: '',
  accent: '#8a3f4b',
}

/** Gli operai che smontano un piano, col casco giallo; chi comanda ha quello bianco. */
const worker = (id, shirt, skin, accent = '#f7c62f') => ({ id: `worker-${id}`, shirt, hair: '#3a2a22', skin, pants: '#34506e', style: 'cap', accessory: 'helmet', accent })
export const WORKERS = {
  picker: worker('picker', '#e8752a', '#e0a97f'),
  carrier: worker('carrier', '#e8752a', '#8a5638'),
  idler: worker('idler', '#4f9fd0', '#f2c9a5'),
  foreman: worker('foreman', '#c9d845', '#b97b52', '#f2f5f4'),
}

/** Mescola due colori esadecimali. */
export function mix(a, b, t) {
  const p = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16)
  return (
    '#' +
    [0, 1, 2]
      .map(i =>
        Math.round(p(a, i) + (p(b, i) - p(a, i)) * t)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

function grid() {
  return Array.from({ length: SPRITE_H }, () => Array(SPRITE_W).fill(''))
}

/**
 * Una figura. `pose`: stand, type, tap, drink, cheer, lift, angry, sheet, board; `frame` sceglie il fotogramma.
 * Di spalle le cose in mano non si vedono: stanno davanti, coperte dal corpo.
 * `look`: { shirt, hair, skin, pants, style, accessory, accent }.
 */
export function paint(look, { pose, dir, frame, small, talk }) {
  const g = grid(),
    side = dir === 'left' || dir === 'right',
    back = dir === 'up',
    angry = pose === 'angry'
  const put = (x, y, c) => {
    if (c && g[y] && x >= 0 && x < SPRITE_W) g[y][x] = c
  }
  const rect = (x, y, w, h, c) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c)
  }
  const skin = angry ? mix(look.skin, '#e2574c', 0.45) : look.skin
  const colors = {
    S: skin,
    s: mix(skin, '#5a2f2a', 0.22),
    E: '#1b1a22',
    K: mix(skin, '#e8705f', 0.4),
    H: look.hair,
    h: mix(look.hair, '#000000', 0.28),
    A: look.accent,
    a: mix(look.accent, '#000000', 0.3),
  }
  const stamp = (rows, x, y) =>
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== '.') put(x + i, y + j, colors[row[i]])
    })
  const shirt = look.shirt,
    shade = mix(shirt, '#0b1211', 0.3),
    light = mix(shirt, '#ffffff', 0.22),
    pants = look.pants,
    shoe = '#2a2320'

  const legs = pose === 'crouch' ? 1 : small ? 3 : 5,
    trunk = small ? 5 : 7
  const walking = ['walk', 'sheet', 'folder', 'box', 'cup'].includes(pose) ? frame % 4 : 0
  const bob = walking % 2 ? 1 : pose === 'cheer' && frame % 2 ? 2 : 0
  const ground = FOOT.y - (pose === 'cheer' && frame % 2 ? 2 : 0)
  // gambe
  const leg = (x, lift, forward = 0) => {
    rect(x + forward, ground - legs - 1, 3, legs - lift, pants)
    rect(x + forward, ground - 1 - lift, 3, 1, shoe)
    if (side) put(x + forward + 3, ground - 1 - lift, shoe)
  }
  if (side) {
    const step = walking === 1 ? 2 : walking === 3 ? -2 : 0
    // chi frena punta i piedi in avanti
    if (pose === 'skid') {
      leg(12, 0, 0)
      leg(14, 1, 0)
    } else {
      leg(10, step < 0 ? 0 : step ? 1 : 0, -step)
      leg(11, step > 0 ? 0 : step ? 1 : 0, step)
    }
  } else {
    leg(8, walking === 1 ? 2 : 0)
    leg(13, walking === 3 ? 2 : 0)
  }
  // corpo
  const waist = ground - legs - 1 - (walking % 2 ? 1 : 0),
    top = waist - trunk
  const x = side ? 8 : 7,
    w = side ? 8 : 10
  rect(x, top + 1, w, trunk - 1, shirt)
  rect(x + 1, top, w - 2, 1, light)
  rect(x, waist - 1, w, 1, shade)
  rect(x + 1, waist, w - 2, 1, pants)
  if (!back) {
    if (look.accessory === 'crown') {
      rect(side ? 13 : 10, top, side ? 3 : 4, 3, '#eef4f2')
      rect(side ? 14 : 10, top + 1, side ? 2 : 4, 1, look.accent)
    } else if (look.accessory === 'tie') {
      if (side) rect(14, top + 1, 1, 4, look.accent)
      else {
        rect(10, top, 4, 1, '#eef4f2')
        rect(11, top + 1, 2, trunk - 2, look.accent)
      }
    } else if (!side && look.accessory !== 'scarf') rect(11, top, 2, 1, skin)
  }
  // braccia
  const hand = (hx, hy) => rect(hx, hy, 2, 2, skin)
  const arm = (ax, from, len) => {
    rect(ax, from, 2, len, shade)
    hand(ax, from + len)
  }
  if (side) {
    if (pose === 'skid') {
      rect(4, top, 5, 2, shade)
      hand(3, top - 2)
      rect(13, top - 1, 3, 2, shade)
      hand(16, top - 3)
    } else if (pose === 'crouch') {
      rect(12, top + 3, 3, 3, shade)
      hand(15, top + 5)
    } else if (['sheet', 'folder', 'box', 'cup'].includes(pose)) {
      rect(11, top + 2, 4, 2, shade)
      hand(15, top + 2)
    } else if (pose === 'wave' || pose === 'talk') {
      rect(12, top - 1, 3, 4, shade)
      hand(14 + (frame % 2), top - 2)
    } else if (pose === 'board' || pose === 'notes') rect(11, top + 2, 3, 2, shade)
    else if (pose === 'phone') rect(10, top, 3, 4, shade)
    else if (pose === 'think') rect(12, top + 1, 3, 2, shade)
    else if (pose === 'drink') {
      rect(12, top + 1, 3, 2, shade)
      hand(15, top - (frame % 2 ? 2 : 0))
    } else {
      const swing = walking === 1 ? -2 : walking === 3 ? 2 : 0
      arm(11 + swing, top + 2, trunk - 4)
    }
  } else if (pose === 'cheer') {
    for (const ax of [4, 18]) {
      rect(ax, top - 4, 2, 6, shade)
      hand(ax, top - 6)
    }
  } else if (pose === 'lift') {
    // le braccia tese a reggere qualcosa sopra la testa
    for (const ax of [4, 18]) {
      rect(ax, top - 9, 2, 11, shade)
      hand(ax, top - 11)
    }
  } else if (angry) {
    arm(5, top + 1, trunk - 3)
    const up = frame % 2
    rect(17, up ? top - 3 : top + 1, 2, 4, shade)
    hand(17, up ? top - 5 : top + 4)
  } else if (pose === 'type') {
    const f = frame % 2
    rect(5, top + 2, 2, 3, shade)
    rect(17, top + 2, 2, 3, shade)
    if (!back) {
      hand(8, top + 4 - f)
      hand(14, top + 3 + f)
    }
  } else if (pose === 'tap') {
    arm(5, top + 1, trunk - 3)
    rect(17, top - 1 + (frame % 2), 2, 4, shade)
    hand(17, top - 3 + (frame % 2))
  } else if (pose === 'wave') {
    arm(5, top + 1, trunk - 3)
    rect(18, top - 4, 2, 6, shade)
    hand(18 + (frame % 2), top - 6)
  } else if (pose === 'phone' || pose === 'think') {
    arm(5, top + 1, trunk - 3)
    rect(17, top, 2, 4, shade)
  } else if (pose === 'talk') {
    arm(5, top + 1, trunk - 3)
    const up = frame % 2
    rect(17, top + 1 - up, 3, 2, shade)
    hand(19, top - 1 - up)
  } else if (pose === 'drink') {
    arm(5, top + 1, trunk - 3)
    rect(17, top + 1, 2, 3, shade)
    if (!back) hand(15, top + (frame % 2 ? 0 : 3))
  } else if (pose === 'remote') {
    arm(5, top + 1, trunk - 3)
    rect(17, top + 1, 2, 3, shade)
  } else if (['sheet', 'folder', 'board', 'notes', 'box'].includes(pose)) {
    rect(5, top + 2, 2, 3, shade)
    rect(17, top + 2, 2, 3, shade)
  } else {
    arm(5, top + 1, trunk - 3 - (walking === 1 ? 1 : 0))
    arm(17, top + 1, trunk - 3 - (walking === 3 ? 1 : 0))
  }
  // testa
  const hx = 6,
    hy = top - 9 + (pose === 'nod' ? frame % 2 : 0),
    hair = HAIR[look.style]
  if (back) {
    rect(hx + 2, hy, 8, 1, colors.H)
    rect(hx + 1, hy + 1, 10, 1, colors.H)
    rect(hx, hy + 2, 12, 6, colors.H)
    rect(hx + 1, hy + 8, 10, 1, colors.h)
    rect(hx + 3, hy + 9, 6, 1, colors.s)
    stamp(hair.rows.slice(0, -hair.top + 2), hx - 1, hy + hair.top)
    if (hair.long > 8) {
      rect(hx - 1, hy + 2, 14, hair.long - 3, colors.H)
      rect(hx, hy + hair.long - 1, 12, 1, colors.h)
    }
    for (const [i, j] of [
      [3, 4],
      [4, 5],
      [8, 3],
      [7, 4],
    ])
      put(hx + i, hy + j, colors.h)
  } else {
    stamp(HEAD[side ? 'right' : 'down'], hx, hy)
    if (side) {
      stamp(hair.rows.slice(0, -hair.top + 3), hx - 1, hy + hair.top)
      const wide = hair.long > 8 ? 5 : 4
      rect(hx - (hair.long > 7 ? 1 : 0), hy + 3, wide, hair.long - 3, colors.H)
      rect(hx, hy + hair.long, wide - 1, 1, colors.h)
      if (look.style === 'cap') rect(hx + 11, hy + 2, 4, 1, colors.a)
    } else stamp(hair.rows, hx - 1, hy + hair.top)
    // espressione
    if (side) {
      if (pose === 'cheer' || pose === 'skid') rect(hx + 9, hy + 7, 2, pose === 'skid' ? 2 : 1, '#7a2f2c')
    } else if (angry) {
      rect(hx + 2, hy + 4, 2, 1, colors.h)
      rect(hx + 8, hy + 4, 2, 1, colors.h)
      put(hx + 4, hy + 5, colors.h)
      put(hx + 7, hy + 5, colors.h)
      rect(hx + 4, hy + 8, 4, 1, '#5a1d1c')
    } else if (pose === 'cheer') rect(hx + 4, hy + 7, 4, 2, '#7a2f2c')
    else if (frame === 'blink') {
      for (const i of [3, 8]) {
        put(hx + i, hy + 5, skin)
      }
    } else rect(hx + 5, hy + 8, 2, 1, colors.s)
    if (talk && !angry && pose !== 'cheer') side ? rect(hx + 9, hy + 7, 2, 2, '#7a2f2c') : rect(hx + 4, hy + 7, 4, 2, '#7a2f2c')
  }
  // accessori
  const acc = look.accessory,
    accent = look.accent
  if (acc === 'glasses' && !back) {
    if (side) {
      rect(hx + 3, hy + 5, 3, 1, INK)
      rect(hx + 6, hy + 4, 3, 1, INK)
      put(hx + 6, hy + 5, '#cfe9f2')
      put(hx + 8, hy + 5, '#cfe9f2')
      rect(hx + 6, hy + 7, 3, 1, INK)
    } else
      for (const i of [2, 7]) {
        rect(hx + i, hy + 4, 3, 1, INK)
        rect(hx + i, hy + 7, 3, 1, INK)
        for (const j of [5, 6]) {
          put(hx + i, hy + j, '#cfe9f2')
          put(hx + i + 2, hy + j, '#cfe9f2')
        }
        if (i === 2) rect(hx + 5, hy + 5, 2, 1, INK)
      }
  }
  if (acc === 'headphones') {
    rect(hx + 2, hy + hair.top - 1 + (look.style === 'bun' ? 3 : 0), 8, 1, accent)
    if (side) rect(hx + 3, hy + 4, 3, 4, accent)
    else {
      rect(hx - 2, hy + 4, 2, 4, accent)
      rect(hx + 12, hy + 4, 2, 4, accent)
    }
  }
  if (acc === 'beard' && !back) {
    if (side) {
      rect(hx + 5, hy + 8, 6, 1, colors.H)
      rect(hx + 4, hy + 9, 6, 1, colors.h)
    } else {
      rect(hx, hy + 7, 1, 1, colors.H)
      rect(hx + 11, hy + 7, 1, 1, colors.H)
      rect(hx + 1, hy + 8, 10, 1, colors.H)
      rect(hx + 5, hy + 8, 2, 1, '#8a3f3a')
      rect(hx + 2, hy + 9, 8, 1, colors.h)
    }
  }
  if (acc === 'scarf') {
    rect(x, top, w, 2, accent)
    rect(side ? 9 : 14, top + 2, 2, 3, mix(accent, '#000000', 0.2))
  }
  if (acc === 'crown') {
    const cy = hy + hair.top - 3
    rect(hx + 3, cy + 1, 7, 2, accent)
    for (const i of [3, 6, 9]) put(hx + i, cy, accent)
    put(hx + 6, cy + 1, '#e2574c')
    rect(hx + 3, cy + 2, 7, 1, mix(accent, '#000000', 0.25))
  }
  if (acc === 'band') rect(hx, hy + 2, 12, 1, accent)
  // il casco di chi lavora al palazzo: va sopra un berretto dello stesso colore
  if (acc === 'helmet') {
    rect(hx + 4, hy - 3, 4, 3, mix(accent, '#ffffff', 0.45))
    rect(side ? hx : hx - 1, hy + 2, side ? 15 : 14, 1, mix(accent, '#000000', 0.18))
  }
  // cose in mano
  if (pose === 'sheet') {
    if (side) {
      rect(14, top, 5, 6, '#eef4f2')
      rect(15, top + 2, 3, 1, '#8aa39e')
    } else if (!back) {
      rect(9, top + 1, 7, 6, '#eef4f2')
      rect(10, top + 3, 5, 1, '#8aa39e')
      rect(10, top + 5, 3, 1, '#8aa39e')
      hand(7, top + 4)
      hand(16, top + 4)
    }
  }
  // la cartellina di una riunione: ambra, con la linguetta
  if (pose === 'folder' && !back) {
    const fx = side ? 13 : 8,
      fw = side ? 7 : 9
    rect(fx, top - 1, 4, 1, '#f0c64a')
    rect(fx, top, fw, 6, '#e6b45c')
    rect(fx, top + 5, fw, 1, '#a87843')
    rect(fx + 2, top + 2, fw - 4, 1, '#fff0bd')
    if (side) hand(13, top + 3)
    else {
      hand(6, top + 3)
      hand(16, top + 3)
    }
  }
  // lo scatolone di chi trasloca: di spalle se ne vedono solo gli angoli
  if (pose === 'box') {
    const bx = side ? 13 : back ? 5 : 7,
      bw = side ? 8 : back ? 14 : 10,
      by = top + (back ? 1 : 0)
    if (back)
      for (const cx of [bx - 1, bx + bw - 1]) {
        rect(cx, by, 2, 6, '#a87843')
        put(cx, by, '#d9ab6c')
      }
    else {
      rect(bx, by, bw, 7, '#c08d52')
      rect(bx, by, bw, 1, '#e0b77c')
      rect(bx, by + 6, bw, 1, '#8d6236')
      rect(bx + (bw >> 1) - 1, by, 2, 4, '#efe0bd')
      if (side) hand(bx, by + 5)
      else {
        hand(bx - 1, by + 4)
        hand(bx + bw - 1, by + 4)
      }
    }
  }
  if (pose === 'phone' && side) {
    rect(hx + 4, hy + 3, 2, 7, '#c9574d')
    rect(hx + 6, hy + 3, 1, 2, '#c9574d')
    rect(hx + 6, hy + 8, 2, 2, '#c9574d')
    hand(hx + 4, hy + 6)
  } else if (pose === 'phone' && !back) {
    rect(18, hy + 3, 2, 7, '#c9574d')
    rect(16, hy + 3, 2, 2, '#c9574d')
    rect(16, hy + 8, 2, 2, '#c9574d')
    hand(18, hy + 5)
  }
  // il telecomando del proiettore
  if (pose === 'remote' && !back && !side) {
    rect(16, top - 3, 3, 6, '#dfe7e5')
    put(17, top - 2, '#e2574c')
    put(17, top, '#5f7470')
    hand(17, top + 2)
  }
  if (pose === 'think' && !back) {
    hand(14, hy + 9)
    if (!side) rect(16, hy + 10, 2, 2, shade)
  }
  if ((pose === 'board' || pose === 'notes') && side) {
    rect(14, top - 1, 5, 7, '#a8783f')
    rect(15, top, 3, 5, '#eef4f2')
    rect(15, top + 2, 3, 1, '#8aa39e')
    hand(13, top + 3)
    if (pose === 'notes') {
      const f = frame % 2
      hand(16 + f, top + 3)
      rect(16 + f, top, 1, 3, '#f0c64a')
    }
  } else if ((pose === 'board' || pose === 'notes') && !back) {
    rect(9, top + 1, 7, 6, '#a8783f')
    rect(10, top + 2, 5, 5, '#eef4f2')
    rect(11, top + 1, 3, 1, '#7d8f8b')
    rect(11, top + 4, 3, 1, '#8aa39e')
    hand(7, top + 4)
    if (pose === 'notes') {
      const f = frame % 2
      hand(14 + f, top + 4)
      rect(14 + f, top + 1, 1, 3, '#f0c64a')
    } else hand(16, top + 4)
  }
  if (pose === 'cup' && !back) {
    rect(side ? 16 : 15, top - 1, 4, 4, '#e8efed')
    rect(side ? 17 : 16, top - 1, 2, 1, '#6b4226')
  }
  if (pose === 'drink' && !back) {
    const up = frame % 2,
      mx = side ? 17 : up ? 12 : 13,
      my = side ? top - (up ? 3 : 1) : top + (up ? -1 : 2)
    rect(mx, my, 3, 3, '#e8efed')
    put(mx + 1, my, '#6b4226')
  }
  // contorno: ogni pixel vuoto che tocca la figura
  const out = g.map(r => [...r])
  for (let j = 0; j < SPRITE_H; j++)
    for (let i = 0; i < SPRITE_W; i++)
      if (!g[j][i] && (g[j - 1]?.[i] || g[j + 1]?.[i] || g[j][i - 1] || g[j][i + 1])) out[j][i] = INK
  return dir === 'left' ? out.map(r => r.reverse()) : out
}

/**
 * Una raccolta che non cresce per sempre: oltre `limit` se ne va quello che non si usa da più tempo, mai quello in uso.
 * Così chi è nella stanza non va ridisegnato.
 */
export class Recent extends Map {
  constructor(limit) {
    super()
    this.limit = limit
  }
  get(key) {
    const value = super.get(key)
    if (value !== undefined) {
      super.delete(key)
      super.set(key, value)
    }
    return value
  }
  set(key, value) {
    super.delete(key)
    super.set(key, value)
    if (this.size > this.limit) super.delete(this.keys().next().value)
    return this
  }
}

// la stanza più piena, coi suoi passi e le sue pose, ne usa meno della metà
const ready = new Recent(1500)
export function sprite(look, options) {
  const key = `${look.id}|${look.shirt}|${look.style}|${look.accessory}|${options.pose}|${options.dir}|${options.frame}|${options.small ? 1 : 0}|${options.talk ? 1 : 0}`
  let canvas = ready.get(key)
  if (canvas) return canvas
  canvas = picture(SPRITE_W, SPRITE_H, ctx =>
    paint(look, options).forEach((row, y) =>
      row.forEach((c, x) => {
        if (c) {
          ctx.fillStyle = c
          ctx.fillRect(x, y, 1, 1)
        }
      }),
    ),
  )
  ready.set(key, canvas)
  return canvas
}

const lit = new Recent(60)
onForget(() => {
  ready.clear()
  lit.clear()
})
/** La stessa figura con un bordo di luce attorno, per far capire che ci si può cliccare. */
export function glow(image, color) {
  const key = image,
    made = lit.get(key)?.[color]
  if (made) return made
  const canvas = picture(SPRITE_W + 2, SPRITE_H + 2, ctx => {
    for (const [x, y] of [
      [0, 1],
      [2, 1],
      [1, 0],
      [1, 2],
    ])
      ctx.drawImage(image, x, y)
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = color
    ctx.fillRect(0, 0, SPRITE_W + 2, SPRITE_H + 2)
  })
  lit.set(key, { ...lit.get(key), [color]: canvas })
  return canvas
}

// ---- aspetto: dipende solo dal nome, così è sempre lo stesso

const SHIRTS = ['#3fa7d6', '#e2694f', '#9a6fd0', '#5fae57', '#d99a2b', '#d65f93', '#3f7fd0', '#b5bf3c', '#c9774a', '#58b8a0']
const HAIR_COLORS = ['#3a2a22', '#7a4a2a', '#c98f3f', '#20202a', '#a3472f', '#d9c08a', '#5b5f6b']
const SKINS = ['#f2c9a5', '#e0a97f', '#b97b52', '#8a5638', '#f6d8bd']
const PANTS = ['#36485e', '#4a4038', '#3a5148', '#54465f']
const ACCENTS = ['#f0c64a', '#e8efed', '#e2574c', '#6fd0e0', '#8fdc86']
export const LEAD = {
  shirt: '#2f3d4f',
  hair: '#c9cfd4',
  skin: SKINS[0],
  pants: '#26313f',
  style: 'parted',
  accessory: 'tie',
  accent: '#e6b45c',
}

function hash(t) {
  let h = 2166136261
  for (const c of t) h = Math.imul(h ^ c.codePointAt(0), 16777619)
  h ^= h >>> 15
  h = Math.imul(h, 2246822519)
  return (h ^ (h >>> 13)) >>> 0
}

/**
 * Un aspetto per persona. Gli agenti principali hanno colori diversi fra loro; gli aiutanti la maglia del loro agente, più
 * chiara.
 */
export function looksOf(people) {
  const looks = new Map(),
    shirts = new Set(),
    shapes = new Set()
  const pick = (list, n, used) => {
    for (let i = 0; i < list.length; i++) {
      const v = list[(n + i) % list.length]
      if (!used.has(v)) {
        used.add(v)
        return v
      }
    }
    return list[n % list.length]
  }
  for (const p of people) {
    if (p.role === 'lead') {
      looks.set(p.id, { id: p.id, ...LEAD })
      continue
    }
    const h = hash(p.id),
      parent = p.role === 'helper' && looks.get(p.parent)
    const shirt = parent ? mix(parent.shirt, '#ffffff', 0.28) : pick(SHIRTS, h, shirts)
    // stessa pettinatura e stesso accessorio insieme non capitano due volte
    let style = h >>> 4,
      accessory = h >>> 9
    while (
      shapes.has(`${style % HAIRS.length}/${accessory % ACCESSORIES.length}`) &&
      shapes.size < HAIRS.length * ACCESSORIES.length
    ) {
      style++
      if (style % HAIRS.length === 0) accessory++
    }
    shapes.add(`${style % HAIRS.length}/${accessory % ACCESSORIES.length}`)
    looks.set(p.id, {
      id: p.id,
      shirt,
      hair: HAIR_COLORS[(h >>> 13) % HAIR_COLORS.length],
      skin: SKINS[(h >>> 17) % SKINS.length],
      pants: PANTS[(h >>> 21) % PANTS.length],
      style: HAIRS[style % HAIRS.length],
      accessory: ACCESSORIES[accessory % ACCESSORIES.length],
      accent: ACCENTS[(h >>> 24) % ACCENTS.length],
    })
  }
  return looks
}

const light = hex =>
  [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
/** Il contrasto fra due colori, da 1 a 21. */
export const contrast = (a, b) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/**
 * La targhetta di un abbonamento: due lettere del nome, il colore scelto in T3 e un testo che ci si legge sopra; grigia se non
 * ha colore.
 */
export function chipOf({ provider, account, color }) {
  if (!provider) return null
  const back = color ?? '#9fb0ad',
    dark = contrast(back, '#000000') >= contrast(back, '#ffffff')
  // il bordo stacca le tinte scure dallo sfondo scuro, e quelle chiare dal legno
  return {
    text: (account || provider).slice(0, 2).toUpperCase(),
    back,
    ink: dark ? '#000000' : '#ffffff',
    edge: dark ? '#0b1211' : mix(back, '#ffffff', 0.55),
  }
}
