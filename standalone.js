// Inline the local assets so a single HTML file can travel with a loop code.
const { readFileSync } = require('node:fs')
const read = name => readFileSync(__dirname + '/web/' + name, 'utf8')
const favicon = 'data:image/svg+xml;base64,' + Buffer.from(read('radio.svg')).toString('base64')
const page = read('index.html')
  .replaceAll('radio.svg', favicon)
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '</style>')
  .replace(/<script defer src="(\w+\.js)"><\/script>/g, '')
  .replace('</body>', () => ['music.js', 'coast.js', 'app.js']
    .map(file => '<script>\n' + read(file) + '</script>').join('\n') + '\n</body>')
process.stdout.write(page)
