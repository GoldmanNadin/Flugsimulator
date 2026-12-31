// Packt das fertige Spiel als ZIP: GitHub zeigt HTML-Dateien als Text an, ZIP-Dateien lädt der Browser direkt herunter.
import {readFileSync,writeFileSync} from 'node:fs'
import {deflateRawSync,crc32} from 'node:zlib'
const name=Buffer.from('Flugsimulator-A320neo.html'),data=readFileSync('dist/index.html'),z=deflateRawSync(data,{level:9})
const head=(sig,extra)=>{const b=Buffer.alloc(26);b.writeUInt16LE(20,0);b.writeUInt16LE(8,4);b.writeUInt16LE(0x5c21,8);b.writeUInt32LE(crc32(data),10);b.writeUInt32LE(z.length,14);b.writeUInt32LE(data.length,18);b.writeUInt16LE(name.length,22);return Buffer.concat([Buffer.from(sig,'hex'),...extra,b])}
const local=Buffer.concat([head('504b0304',[]),name,z]),dir=Buffer.concat([head('504b0102',[Buffer.from([20,0])]),Buffer.alloc(14),name])
const end=Buffer.alloc(22);end.write('504b0506',0,'hex');end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(dir.length,12);end.writeUInt32LE(local.length,16)
writeFileSync('Flugsimulator-A320neo.zip',Buffer.concat([local,dir,end]))
