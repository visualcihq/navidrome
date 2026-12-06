// Writes a small made-up music library for the VisualCI screenshots: the audio of a
// test fixture under new ID3v2.4 tags, so every song, album and artist is fixed.
// usage: node visualci/library.mjs <music folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = process.argv[2]
if (!out) throw new Error('usage: node visualci/library.mjs <music folder>')

const here = dirname(fileURLToPath(import.meta.url))
const fixture = readFileSync(
  join(here, '../../tests/fixtures/artist/an-album/test.mp3'),
)
// Keep only the MPEG frames: drop the fixture's ID3v2 header and ID3v1 trailer
const id3Size =
  (fixture[6] << 21) | (fixture[7] << 14) | (fixture[8] << 7) | fixture[9]
let audio = fixture.subarray(10 + id3Size)
if (
  audio.subarray(audio.length - 128, audio.length - 125).toString() === 'TAG'
) {
  audio = audio.subarray(0, audio.length - 128)
}

const syncsafe = (n) =>
  Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f])

const frame = (id, text) => {
  const body = Buffer.concat([Buffer.from([3]), Buffer.from(text, 'utf8')]) // 3 = UTF-8
  const header = Buffer.alloc(10)
  header.write(id, 0, 'latin1')
  syncsafe(body.length).copy(header, 4)
  return Buffer.concat([header, body])
}

const tag = (fields) => {
  const frames = Buffer.concat(
    Object.entries(fields).map(([id, v]) => frame(id, String(v))),
  )
  const header = Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]) // "ID3" v2.4
  syncsafe(frames.length).copy(header, 6)
  return Buffer.concat([header, frames])
}

const albums = [
  [
    'Northern Lights',
    'Aurora Fields',
    2021,
    'Ambient',
    [
      'First Light',
      'Polar Night',
      'Magnetic',
      'Solar Wind',
      'Green Curtain',
      'Midnight Sun',
      'Arctic Circle',
      'Afterglow',
    ],
  ],
  [
    'City Blocks',
    'The Commuters',
    2019,
    'Indie Rock',
    [
      'Rush Hour',
      'Last Train',
      'Crosswalk',
      'Neon Signs',
      'Overpass',
      'Night Shift',
      'Downtown',
    ],
  ],
  [
    'Low Tide',
    'Marina Vale',
    2023,
    'Folk',
    [
      'Driftwood',
      'Salt and Stone',
      'Harbour Lights',
      'Fog Bank',
      'Shoreline',
      'The Lighthouse',
    ],
  ],
  [
    'Signal',
    'Static Bloom',
    2022,
    'Electronic',
    [
      'Carrier Wave',
      'Feedback Loop',
      'Modulate',
      'Low Pass',
      'White Noise',
      'Oscillator',
      'Phase',
    ],
  ],
  [
    'Hand Me Downs',
    'The Commuters',
    2016,
    'Indie Rock',
    ['Old Coat', 'Borrowed Time', 'Second Hand', 'Attic', 'Heirloom'],
  ],
  [
    'Quiet Hours',
    'Aurora Fields',
    2018,
    'Ambient',
    [
      'Dawn Chorus',
      'Still Water',
      'Slow Clouds',
      'Moss',
      'Evening Rain',
      'Lantern',
    ],
  ],
  [
    'Field Recordings',
    'Marina Vale',
    2020,
    'Folk',
    ['Meadow', 'Hedgerow', 'Stone Wall', 'Orchard'],
  ],
]

let count = 0
for (const [album, artist, year, genre, titles] of albums) {
  const dir = join(out, artist, album)
  mkdirSync(dir, { recursive: true })
  titles.forEach((title, i) => {
    const track = String(i + 1).padStart(2, '0')
    const tags = tag({
      TIT2: title,
      TPE1: artist,
      TPE2: artist,
      TALB: album,
      TRCK: `${i + 1}/${titles.length}`,
      TDRC: year,
      TCON: genre,
    })
    writeFileSync(
      join(dir, `${track} ${title}.mp3`),
      Buffer.concat([tags, audio]),
    )
    count++
  })
}
console.log(`wrote ${count} songs in ${albums.length} albums to ${out}`)
