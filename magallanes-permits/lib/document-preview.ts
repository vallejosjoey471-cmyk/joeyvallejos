export function isImageDocumentUrl(url:string):boolean{
 try{return /\.(?:jpe?g|png|webp)$/i.test(new URL(url,'https://preview.invalid').pathname);}catch{return false;}
}
