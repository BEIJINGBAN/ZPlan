import fs from 'node:fs'
let assets=Object.fromEntries(fs.readdirSync('web').map(f=>['/'+f,fs.readFileSync('web/'+f,'utf8')]))
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js','const assets='+JSON.stringify(assets)+',catalog='+fs.readFileSync('tools.json')+',sql='+fs.readFileSync('queries.json')+';\n'+fs.readFileSync('worker.mjs'))
