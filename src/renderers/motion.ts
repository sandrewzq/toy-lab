import type { Motion, Piece } from '../types'

// Geometry lives in the reader. The package supplies only numeric parameters.
export function move(pieces: Piece[], m: Motion, t: number): Piece[] {
  switch (m.kind) {
    case 'hinge': {
      const a = t * m.max
      return pieces.map((piece, index) => {
        const i = index - pieces.length + m.count
        return i < 0
          ? piece
          : {
              ...piece,
              p: [
                [i, 1, 1],
                [i + 1, 1, 1],
                [i + 1, 1 - Math.cos(a), 1 + Math.sin(a)],
                [i, 1 - Math.cos(a), 1 + Math.sin(a)],
              ],
            }
      })
    }
    case 'accordion': {
      const a = ((m.start + t * m.range) * Math.PI) / 180
      const point = (i: number, z: number) => [i * Math.cos(a), (i % 2) * Math.sin(a), z]
      return pieces.map((piece, i) => ({
        ...piece,
        p: [point(i, 0), point(i + 1, 0), point(i + 1, 1), point(i, 1)],
      }))
    }
    case 'bridge': {
      const a = t * m.max,
        x = 1 + Math.cos(a),
        z = 1 + Math.sin(a)
      return [
        ...pieces.slice(0, -1),
        {
          ...pieces[pieces.length - 1],
          p: [
            [1, 0, 1],
            [x, 0, z],
            [x, 1, z],
            [1, 1, 1],
          ],
        },
      ]
    }
    case 'ball':
      return pieces
  }
}
