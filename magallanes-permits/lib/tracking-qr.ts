export function trackingQrUrl(token:string,origin:string,configuredBase?:string){
 return new URL(`/track/${encodeURIComponent(token)}`,configuredBase||origin).href;
}
// The QR's original quiet zone is retained. Text is added below, never over it.
export function referenceQrImage(qr:HTMLCanvasElement,reference:string,card:HTMLCanvasElement){
 card.width=520;card.height=600;
 const context=card.getContext('2d');if(!context)throw new Error('QR image is unavailable.');
 context.fillStyle='#ffffff';context.fillRect(0,0,520,600);
 context.drawImage(qr,40,24,440,440);
 context.textAlign='center';context.fillStyle='#173958';context.font='600 18px sans-serif';context.fillText('BuildTrack | Application tracking',260,493,480);
 context.font='700 25px sans-serif';context.fillText(reference,260,534,480);
 context.fillStyle='#526c84';context.font='16px sans-serif';context.fillText('Scan to view application status and progress',260,570,480);
 return card.toDataURL('image/png');
}
