export type Decoded={img:HTMLImageElement;source:string}
export async function readPhoto(file:File):Promise<Decoded>{
  if(!file.size||file.size>16*1024*1024)throw new Error('请选择不超过 16 MB 的图片')
  const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer())
  const signature=String.fromCharCode(...bytes)
  const mime=signature.startsWith('\x89PNG\r\n\x1a\n')?'png':signature.startsWith('\xff\xd8\xff')?'jpeg':
    signature.startsWith('RIFF')&&signature.slice(8)==='WEBP'?'webp':''
  if(!mime)throw new Error('只支持 JPG、PNG、WebP 图片')
  const source=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=()=>reject(new Error('图片读取失败，请重新选择'))
    reader.onload=()=>resolve(String(reader.result))
    reader.readAsDataURL(file.slice(0,file.size,'image/'+mime))
  })
  const img=new Image();img.src=source
  try{await img.decode()}catch{throw new Error('图片无法打开，请选择其他文件')}
  if(img.naturalWidth*img.naturalHeight>64000000)throw new Error('图片太大，请选择 6400 万像素以内的图片')
  return {source,img}
}
