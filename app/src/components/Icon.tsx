// Placeholder pixel art: each string is one row, each letter a colour ("." is empty).
const colors: Record<string, string> = {
  k: '#4e2434', w: '#fffaf4', o: '#f0a04b', y: '#fbd25a', p: '#f27ba0', l: '#fdb2c6',
  r: '#e0566f', g: '#7cc46a', d: '#4f8a4a', b: '#6f7fd8', u: '#b58cf0', n: '#a8693a', c: '#fde7b4',
}

const art = {
  banana: ['.........kk.', '.........kn.', '........kyk.', '.......kyyk.', '......kyyyk.', 'kk..kkyyyk..', 'kykkyyyyok..', '.kyyyyyook..', '..kkooook...', '....kkkk....'],
  chocolate: ['..kkkkkkkk..', '..knnknnnk..', '..knnknnnk..', '..kkkkkkkk..', '..knnknnnk..', '..knnknnnk..', '..kkkkkkkk..', '..kppppppk..', '..kppppppk..', '..kkkkkkkk..'],
  almond: ['.....kk.....', '....knnk....', '...knonnk...', '..knonnnnk..', '..knonnnnk..', '..knnnnnnk..', '..knnnnnnk..', '...knnnnk...', '....kkkk....'],
  salad: ['...kk..kk...', '..kggkkggk..', '.kgggrrgggk.', '.kgdggggdgk.', 'kkkkkkkkkkkk', 'kllllllllllk', '.kllllllllk.', '..kllllllk..', '...kkkkkk...'],
  granola: ['...kkkkk....', '..konnoonk..', '.knoonnonok.', 'kkkkkkkkkkkk', 'kuuuuuuuuuuk', '.kuuuuuuuuk.', '..kuuuuuuk..', '...kkkkkk...'],
  bread: ['............', '...kkkkkk...', '..kooooook..', '.koocoocook.', 'koocoocoocok', 'kooooooooook', 'knoooooooonk', '.knnnnnnnnk.', '..kkkkkkkk..'],
  star: ['.....kk.....', '....kyyk....', '....kyyk....', 'kkkkyyyykkkk', 'kyyyyyyyyyyk', '.kyyyyyyyyk.', '..kyyyyyyk..', '..kyyyyyyk..', '.kyyk..kyyk.', '.kk......kk.'],
  meat: ['........kk..', '.......kwwk.', '......kwwwwk', '...kkkkwwkk.', '..koooowk...', '.koooooook..', '.kooooooook.', '.kooooooonk.', '..kooooonk..', '...knnnnk...', '....kkkk....'],
  rice: ['....kkkk....', '..kkwwwwkk..', '.kwwwlwwwwk.', 'kwwlwwwlwwwk', 'kkkkkkkkkkkk', 'kllllllllllk', '.kppppppppk.', '..kppppppk..', '...kkkkkk...'],
  avocado: ['.....kkk....', '....kdddk...', '...kdgggdk..', '..kdgcccgdk.', '..kdgcccgdk.', '.kdgcnnncgdk', '.kdgcnnncgdk', '.kdgccnccgdk', '..kdgggggdk.', '...kkkkkkk..'],
  pancake: ['....kbk.....', '...kbbbkbk..', '..kkkbkkbkk.', '.kcccccccck.', '.kooooooook.', '..kcccccck..', '.kooooooook.', '..kkkkkkkk..'],
  sandwich: ['....kkkk....', '..kkcccckk..', '.kcccccccck.', 'kooooooooook', 'kggggggggggk', 'krrrrrrrrrrk', 'kcccccccccck', '.kkkkkkkkkk.'],
  apple: ['......dk....', '.....dggk...', '..kkkdkkk...', '.krrrkrrrk..', 'krwrrrrrrrk.', 'krrrrrrrrrk.', 'krrrrrrrrrk.', '.krrrrrrrk..', '..krrkrrk...', '...kk.kk....'],
  soup: ['...w...w....', '....w...w...', '...w...w....', '............', 'kkkkkkkkkkkk', 'kooogooorook', '.kuuuuuuuuk.', '..kuuuuuuk..', '...kkkkkk...'],
  milk: ['...kkkkkk...', '...kbbbbk...', '..kkkkkkkk..', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kbbbbbbbbk.', '.kbbwwbbbbk.', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.'],
  berry: ['......kdk...', '...kkkkgk...', '..kbbbk.....', '.kbwbbbkkk..', '.kbbbbkbbbk.', '..kbbkbwbbbk', '.kkkkkbbbbbk', 'kbwbbkkbbbk.', 'kbbbbk.kkk..', '.kkkk.......'],
  mango: ['.......kkd..', '.....kkkgdk.', '...kkyyykk..', '..kyywyyyyk.', '.kyyyyyyyyok', '.kyyyyyyyook', '.kyyyyyyoork', '..kyyyooork.', '...kkoorkk..', '.....kkk....'],
  ketchup: ['....kkkk....', '....kwwk....', '...kkkkkk...', '..krrrrrrk..', '..krrrrrrk..', '..kwwwwwwk..', '..kwrrrrwk..', '..kwwwwwwk..', '..krrrrrrk..', '..kkkkkkkk..'],
  home: ['.....kk.....', '....krrk....', '...krrrrk...', '..krrrrrrk..', '.krrrrrrrrk.', 'kkkkkkkkkkkk', '.kyyyyyyyyk.', '.kyykkkkyyk.', '.kyyknnkyyk.', '.kkkkkkkkkk.'],
  chart: ['........kkk.', '........kuk.', '....kkk.kuk.', '....kpk.kuk.', '....kpk.kuk.', 'kkk.kpk.kuk.', 'kyk.kpk.kuk.', 'kyk.kpk.kuk.', 'kkkkkkkkkkk.'],
  carrot: ['.......kk.kk', '.......kgkgk', '....kkkkggk.', '...koookgkkk', '..koooookggk', '..kooooookk.', '.koonooook..', '.kooooook...', 'kooonook....', 'koooook.....', 'kookkk......', 'kkk.........'],
  trophy: ['.kkkkkkkkkk.', 'kkyywyyyyykk', 'k.kywyyyyk.k', 'k.kywyyyyk.k', '.kkyyyyyykk.', '...kyyyyk...', '....kyyk....', '.....kk.....', '....kyyk....', '..kkkkkkkk..', '..knnnnnnk..', '..kkkkkkkk..'],
  chef: ['....kkkk....', '..kkwwwwkk..', '.kwwwwwwwwk.', 'kwwwwwwwwwwk', 'kwwwwwwwwwwk', '.kkwwwwwwkk.', '..kwkwwkwk..', '..kwwwwwwk..', '..kkkkkkkk..'],
  gear: ['.....kk.....', '..kk.kk.kk..', '..kkkkkkkk..', '...kllllk...', 'kkklk..klkkk', 'kkklk..klkkk', '...kllllk...', '..kkkkkkkk..', '..kk.kk.kk..', '.....kk.....'],
  mic: ['....kkkk....', '...kllllk...', '...kkkkkk...', '...kllllk...', '...kkkkkk...', '.k.kllllk.k.', '.k..kkkk..k.', '..kk....kk..', '....kkkk....', '.....kk.....', '...kkkkkk...'],
}

export type IconName = keyof typeof art

export function Icon({ name, size = 36 }: { name: IconName; size?: number }) {
  const rows = art[name]
  const width = Math.max(...rows.map((r) => r.length))
  const side = Math.max(width, rows.length)
  const viewBox = `${(width - side) / 2} ${(rows.length - side) / 2} ${side} ${side}`
  return (
    <svg width={size} height={size} viewBox={viewBox} shapeRendering="crispEdges" aria-hidden="true" className="shrink-0">
      {rows.flatMap((row, y) =>
        [...row].map((c, x) => (colors[c] ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={colors[c]} /> : null)),
      )}
    </svg>
  )
}
