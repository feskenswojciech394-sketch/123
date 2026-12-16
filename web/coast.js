// Draw at one pixel per dot, then let CSS scale the panorama.
function drawCoast(canvas) {
  const w = canvas.width = 560
  const h = canvas.height = 132
  const ctx = canvas.getContext('2d')
  const horizon = 88
  const sun = 308
  const palettes = [
    ['#32316a','#835797','#ee8498','#ffab83','#ffd18c','#fff5b5','#d37292','#9d5a88','#624e83','#373965','#22294f','#111834','#ffae71','#ff805d'],
    ['#121a49','#263575','#405e9e','#5391ae','#6dcbd1','#d6f8ff','#5384b8','#435b99','#354580','#292f60','#1b234b','#0d1330','#85cddd','#ec88ad'],
    ['#30668f','#4aa6ba','#93d9ce','#ffdab2','#ffecba','#ffffdf','#f3c8b8','#93afbb','#57869a','#395472','#273a58','#141f39','#ffe8a4','#ee836e']
  ]
  const rect = (x, y, width, height, color) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round(x), Math.round(y), width, height)
  }
  function gradient(start, end, colors) {
    const fill = ctx.createLinearGradient(0, start, 0, end)
    colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color))
    rect(0, start, w, end - start, fill)
  }
  function disc(x, y, radius, color) {
    for (let j = -radius; j <= radius; j++) {
      const dx = Math.round(Math.sqrt(radius ** 2 - j ** 2))
      rect(x - dx, y + j, dx * 2 + 1, 1, color)
    }
  }
  let seed
  function random(n) {
    seed = (1664525 * seed + 1013904223) >>> 0
    return Math.floor(n * seed / 4294967296)
  }
  function pine(x, y, height, color) {
    rect(x, y - height, 1, height, color)
    for (let i = 2; i < height * .89; i++) {
      const span = Math.floor(i * .23 * (.5 + (i % 6) / 8)) + random(2)
      rect(x - span, y - height + i, span * 2 + 1, 1, color)
    }
  }
  // Hand-placed ridgelines with small breaks for rocks, pines and sunlit ledges.
  function ridge(points, color, { trees = 0, rock, light, floor = horizon } = {}) {
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]
      const [bx, by] = points[i]
      let rough = 0
      for (let x = ax; x < bx; x++) {
        if (random(3) === 0) rough = random(3) - 1
        const y = Math.round(ay + (by - ay) * (x - ax) / (bx - ax)) + rough
        rect(x, y, 1, floor - y, color)
        if (rock && random(3) === 0) rect(x, y, random(4) + 1, random(8) + 1, rock)
        if (light && random(2)) rect(x, y, random(4) + 1, 1, light)
        if (trees && random(5) === 0) pine(x, y + 2, random(trees) + 4, color)
      }
    }
  }
  function cloud(x, y, length, height, color, edge) {
    for (let j = 0; j < length; j += 2 + random(7)) {
      const t = Math.sin(Math.PI * j / length)
      const rise = Math.round(t * (height / 2 + random(height)))
      const bottom = y + random(3)
      rect(x + j, bottom - rise, 10 + random(14), rise + 1, color)
      if (random(2)) rect(x + j - 5, bottom, random(22) + 5, 1, edge)
    }
  }
  function lighthouse(p) {
    const [,,,,,white,,,shade,wall,dark,ink,gold,red] = p
    const x = 450
    // Tapered striped tower.
    for (let i = 0; i < 38; i++) {
      const span = 5 + Math.floor(i / 9)
      const y = 41 + i
      const stripe = (i >= 8 && i <= 14) || (i >= 24 && i <= 30)
      rect(x - span, y, 2 * span + 1, 1, ink)
      rect(x - span + 1, y, span + 2, 1, stripe ? red : white)
      rect(x + 1, y, span - 1, 1, stripe ? wall : shade)
      rect(x - span + 1, y, 2, 1, stripe ? gold : white)
    }
    for (const y of [44, 58, 73]) rect(x - 2, y, 2, 4, dark)
    rect(x - 8, 39, 17, 2, ink)
    rect(x - 7, 35, 15, 1, ink)
    for (let i = -7; i <= 7; i += 2) rect(x + i, 36, 1, 3, ink)
    rect(x - 5, 29, 11, 10, ink)
    rect(x - 4, 30, 9, 8, gold)
    rect(x - 3, 30, 5, 8, white)
    rect(x + 2, 30, 1, 8, wall)
    rect(x, 19, 1, 5, ink)
    rect(x - 1, 19, 3, 1, red)
    for (let i = 0; i <= 6; i++) {
      rect(x - i, 23 + i, i * 2 + 1, 1, ink)
      if (i > 0) rect(x - i, 23 + i, i, 1, red)
    }
    // Keeper's cottage.
    rect(463, 68, 22, 11, wall)
    rect(463, 68, 10, 11, white)
    rect(481, 59, 3, 8, ink)
    for (let i = 0; i < 8; i++) {
      rect(468 - i, 61 + i, 13 + 2 * i, 1, ink)
      rect(469 - i, 61 + i, 11 + i, 1, red)
      if (i) rect(469 - i, 62 + i, i * 2 - 1, 1, white)
    }
    rect(466, 71, 4, 8, dark)
    for (const wx of [475, 481]) rect(wx, 71, 2, 3, gold)
    for (let i = 0; i < 4; i++) rect(424 + 5 * i, 75, 1, 5, ink)
    rect(424, 76, 16, 1, ink)
  }

  const waves = []
  const stars = []
  let p, base
  function paint(channel) {
    p = palettes[channel]
    seed = 123
    waves.length = stars.length = 0
    gradient(0, horizon, p.slice(0, 5))
    for (let i = 0; i < 105; i++) stars.push([random(w), random(55), random(8)])
    for (const [x, y] of stars) rect(x, y, 1, 1, '#fff5eb77')
    for (const args of [[80,28,105,7],[170,43,67,4],[365,33,26,3],[468,29,98,13],[14,60,175,12],[138,63,93,7],[349,53,47,4],[497,52,68,6]]) {
      cloud(...args, p[6], p[3])
    }
    for (const args of [[0,29,115,15],[83,39,69,6],[492,24,74,12],[0,65,178,12]]) cloud(...args, p[7], p[6])
    const glow = ctx.createRadialGradient(sun, 66, 14, sun, 66, 70)
    glow.addColorStop(0, p[4] + 'ee')
    glow.addColorStop(1, p[4] + '00')
    rect(sun - 70, 0, 140, horizon, glow)
    disc(sun, 66, 22, p[5])
    for (const [x,y,l] of [[282,74,52],[286,78,48],[291,82,40]]) rect(x,y,l,1,p[4])
    for (const args of [[211,70,42,3],[255,63,24,1],[318,71,38,2],[372,61,76,5]]) cloud(...args, p[3], p[4])
    // Distant sea and islands.
    gradient(horizon, h, [p[6], p[7], p[9], p[10]])
    rect(0, horizon, w, 1, p[4])
    for (let i = 0; i < 530; i++) {
      const x = random(w), y = horizon + random(h - horizon)
      rect(x, y, random(14) + 1, 1, p[random(2) ? 4 : 9] + '50')
    }
    for (let i = 0; i < 150; i++) {
      const y = random(42)
      waves.push([sun + random(50 + y) - 25 - y / 2, horizon + y, random(14) + 2, random(7)])
    }
    ridge([[0,48],[155,63],[186,60],[228,79],[242,77],[280,88]],p[7])
    ridge([[335,88],[355,83],[377,76],[385,78],[407,70],[429,75],[510,45],[560,53]],p[7])
    ridge([[0,60],[160,64],[200,80],[218,79],[246,91]],p[8],{floor:91})
    ridge([[356,92],[380,85],[393,84],[415,76],[485,79],[530,62],[560,57]],p[8],{floor:92})
    ridge([[375,99],[409,88],[438,82],[502,67],[560,52]],p[9],{floor:99,trees:6})
    ridge([[0,37],[130,64],[190,88],[223,97]],p[9],{floor:97,trees:8})
    for (const [x,y] of [[355,67],[363,62],[372,65],[256,49],[265,46]]) {
      rect(x,y,2,1,p[9])
      rect(x+2,y+1,2,1,p[9])
      rect(x+4,y-1,2,2,p[9])
    }
    lighthouse(p)
    ridge([[386,112],[397,106],[412,101],[416,88],[426,80],[441,78],[472,78],[489,74],[502,73],[560,69]],p[10],
      {floor:113,rock:p[9],light:p[6]})
    ridge([[414,115],[448,99],[466,92],[492,89],[514,74],[560,71]],p[11],{floor:115,rock:p[10]})
    ridge([[446,131],[483,104],[511,90],[560,69]],p[11],{floor:h,trees:20})
    for (const [x,y,s] of [[497,85,30],[510,89,45],[527,95,53],[548,94,71],[538,84,43]]) pine(x,y,s,p[11])
    ridge([[0,43],[110,82],[143,92],[190,110],[213,112],[245,132]],p[10],{floor:h,trees:14})
    ridge([[0,65],[75,81],[116,101],[182,122],[211,132]],p[11],{floor:h,trees:20})
    for (const [x,y,s] of [[11,78,64],[31,76,46],[155,123,32],[135,117,38]]) pine(x,y,s,p[11])
    // Shade the left edge for the station name.
    const shade = ctx.createLinearGradient(0, 0, 260, 0)
    shade.addColorStop(0, '#0c112abd')
    shade.addColorStop(.55, '#11133177')
    shade.addColorStop(1,'#11133100')
    rect(0, 0, w, h, shade)
    base = ctx.getImageData(0, 0, w, h)
    animate(0, 0)
  }

  function animate(t, energy) {
    ctx.putImageData(base, 0, 0)
    for (const [x, y, size, phase] of waves) {
      const ripple = Math.sin(t * 1.7 + phase)
      ctx.globalAlpha = (.48 + .33 * ripple) * (1 - (y - horizon) / 60)
      rect(x + 4 * ripple, y, size, 1, p[5])
    }
    ctx.globalAlpha = 1
    for (const [x,y,phase] of stars) {
      if (phase === 0 && Math.sin(t * 2 + x) > .3) {
        rect(x - 1, y, 3, 1, p[5])
        rect(x, y - 1, 1, 3, p[5])
      }
    }
    const glow = ctx.createRadialGradient(449, 34, 1, 449, 34, 13 + energy * 6)
    glow.addColorStop(0, '#fffacbaa')
    glow.addColorStop(1, '#ffba6000')
    rect(428,14,42,40,glow)
    for (let i = 0; i < 124; i++) {
      const span = Math.floor(i * .08) + 2
      ctx.globalAlpha = (.35 + energy * .2) * (1 - i / 124)
      rect(446 - i, 34 - span + Math.sin(t * .5) * i * .13, 1, 2 * span, p[5])
    }
    ctx.globalAlpha = 1
  }
  return { paint, animate }
}
