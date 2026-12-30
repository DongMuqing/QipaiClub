import {execFileSync} from 'node:child_process'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
const dir='.cache/gesture'
mkdirSync(dir,{recursive:true})
const run=(tool,args)=>execFileSync(process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin',tool):tool,args,{windowsHide:true,stdio:'inherit'})
run('javac',['-encoding','UTF-8','-d',dir,'android/ShakeDetector.java','tests/ShakeDetectorTest.java'])
run('java',['-cp',dir,'cn.chuanma.game.ShakeDetectorTest'])
console.log('✓ 20～200 Hz 传感器，安卓摇动 1999 / 2000 毫秒边界、重复触发、重新摇动、短暂中断、手动触发、退后台和普通翻转')
