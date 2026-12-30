// Synthetic image for the emulator's imagefile: back camera. This is an
// isolated loopback invitation, with no connection to any hardware camera.
import QRCode from 'qrcode-generator'
import {Resvg} from '@resvg/resvg-js'
import {mkdir,writeFile} from 'node:fs/promises'
const code=QRCode(0,'M')
code.addData('http://127.0.0.1:18337/#421908');code.make()
// The SDK 36 imagefile back camera in this portrait AVD places the centre
// of the preview 152 pixels from the left of the 720 px simulated sensor.
const n=code.getModuleCount(),s=6
let cells=''
for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(code.isDark(y,x)){
  cells+=`<rect x="${152+Math.round((x-n/2)*s)}" y="${360+Math.round((y-n/2)*s)}" width="${s}" height="${s}"/>`
}
await mkdir('.cache/android',{recursive:true})
await writeFile('.cache/android/camera-qr.png',new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720"><rect width="720" height="720" fill="white"/>${cells}</svg>`).render().asPng())
