import { CanvasTexture, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
export interface ParcelPalette { cardboard: string; edge: string; band: string; blue: string; paper: string; ink: string; }
/** Preserve photographic paper fibres while removing the yellow scan cast. */
export function createNaturalPaperMap(source: Texture) {
  const canvas = document.createElement("canvas");
  const image = source.image as HTMLImageElement;
  canvas.width = image.naturalWidth || image.width;
  canvas.height = image.naturalHeight || image.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Paper canvas unavailable");
  context.filter = "saturate(0.55) brightness(1.07)";
  context.drawImage(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(2.2, 2.2); texture.anisotropy = 4;
  return texture;
}
export function createParcelTextures(palette: ParcelPalette) {
  const grainCanvas = document.createElement("canvas");
  grainCanvas.width = grainCanvas.height = 256;
  const grain = grainCanvas.getContext("2d");
  if (!grain) throw new Error("Canvas unavailable");
  const pixels = grain.createImageData(256, 256);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = 110 + Math.floor((Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) * 25);
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
    pixels.data[i + 3] = 255;
  }
  grain.putImageData(pixels, 0, 0);
  const bump = new CanvasTexture(grainCanvas);
  bump.wrapS = bump.wrapT = RepeatWrapping;
  bump.repeat.set(4, 4);
  const logoCanvas = document.createElement("canvas");
  logoCanvas.width = 2048; logoCanvas.height = 854;
  const logo = logoCanvas.getContext("2d");
  if (!logo) throw new Error("Canvas unavailable");
  logo.scale(2048 / 1536, 854 / 640);
  logo.globalAlpha = .9;
  logo.fillStyle = palette.ink;
  logo.font = "700 218px sans-serif";
  logo.fillText("con", 135, 315);
  const conWidth = logo.measureText("con").width;
  logo.fillStyle = palette.blue;
  logo.fillText("X", 135 + conWidth - 4, 315);
  const brandWidth = conWidth + logo.measureText("X").width;
  logo.fillStyle = palette.ink; logo.font = "400 172px sans-serif";
  logo.fillText("brasil", 135 + brandWidth + 5, 315);
  logo.font = "500 27px sans-serif";
  logo.fillText("B R A S I L   E X P R E S S", 145, 390);
  logo.globalAlpha = .42;
  logo.fillRect(145, 472, 1200, 1.5);
  logo.font = "400 21px monospace";
  logo.fillText("ENVIO CONECTADO", 145, 520);
  logo.textAlign = "right"; logo.fillText("CONX / BR", 1345, 520);
  const brand = new CanvasTexture(logoCanvas);
  brand.colorSpace = SRGBColorSpace; brand.anisotropy = 4;
  const labelCanvas = document.createElement("canvas");
  labelCanvas.width = 768; labelCanvas.height = 512;
  const label = labelCanvas.getContext("2d");
  if (!label) throw new Error("Canvas unavailable");
  label.fillStyle = palette.paper; label.fillRect(0, 0, 768, 512);
  label.fillStyle = palette.ink; label.font = "600 48px sans-serif"; label.fillText("conXbrasil", 44, 84);
  label.fillStyle = palette.blue; label.fillRect(44, 112, 680, 3);
  label.fillStyle = palette.ink; label.font = "24px monospace"; label.fillText("EXPRESS / BRASIL", 44, 162);
  label.font = "600 32px monospace"; label.fillText("RP — 008 240 126", 44, 232);
  for (let i = 0; i < 90; i++) if (i % 7 !== 0) label.fillRect(44 + i * 7.5, 282, i % 3 === 0 ? 5 : 2, 126);
  label.font = "20px monospace"; label.fillText("CONECTADO DO INÍCIO AO DESTINO", 44, 464);
  const shippingLabel = new CanvasTexture(labelCanvas);
  shippingLabel.colorSpace = SRGBColorSpace; shippingLabel.anisotropy = 8;
  const handlingCanvas = document.createElement("canvas");
  handlingCanvas.width = 1024; handlingCanvas.height = 512;
  const handling = handlingCanvas.getContext("2d");
  if (!handling) throw new Error("Handling canvas unavailable");
  handling.strokeStyle = palette.ink; handling.fillStyle = palette.ink;
  handling.globalAlpha = .65; handling.lineWidth = 7;
  for (const x of [100, 166]) {
    handling.beginPath(); handling.moveTo(x, 225); handling.lineTo(x, 105);
    handling.moveTo(x - 22, 128); handling.lineTo(x, 105); handling.lineTo(x + 22, 128); handling.stroke();
  }
  handling.beginPath(); handling.moveTo(75, 243); handling.lineTo(195, 243); handling.stroke();
  handling.beginPath(); handling.arc(335, 164, 66, Math.PI, Math.PI * 2);
  handling.lineTo(269, 164); handling.moveTo(335, 164); handling.lineTo(335, 225);
  handling.quadraticCurveTo(335, 252, 312, 242); handling.stroke();
  handling.font = "500 27px monospace"; handling.fillText("MANUSEAR COM CUIDADO", 72, 320);
  handling.globalAlpha = .4; handling.fillRect(72, 360, 850, 2);
  handling.font = "400 23px monospace"; handling.fillText("CONX BRASIL EXPRESS", 72, 411);
  const handlingMarks = new CanvasTexture(handlingCanvas);
  handlingMarks.colorSpace = SRGBColorSpace; handlingMarks.anisotropy = 16;
  return { bump, brand, shippingLabel, handlingMarks };
}
