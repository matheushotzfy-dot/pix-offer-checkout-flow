import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei/core/RoundedBox";
import { useTexture } from "@react-three/drei/core/Texture";
import { RepeatWrapping, SRGBColorSpace, Vector2 } from "three";
// Bundled, downscaled WebP maps (~240KB total vs ~4.7MB 4K originals) for fast first paint.
import colorMapUrl from "@/assets/carton-color.webp";
import normalMapUrl from "@/assets/carton-normalgl.webp";
import roughMapUrl from "@/assets/carton-roughness.webp";
import { createNaturalPaperMap, createParcelTextures, type ParcelPalette } from "./parcelMaterials";

export interface KraftParcelProps { palette: ParcelPalette; onReady: () => void; }
/** Clean bespoke carton with CC0 photographic paper maps, not a battered scan. */
export function KraftParcel({ palette, onReady }: KraftParcelProps) {
  const maps = useTexture({ map: colorMapUrl, normalMap: normalMapUrl, roughnessMap: roughMapUrl }, (loaded) => {
    const all = Array.isArray(loaded) ? loaded : [loaded];
    all.forEach((texture) => {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.repeat.set(1.4, 1.4); texture.anisotropy = 4;
    });
  });
  maps.map.colorSpace = SRGBColorSpace;
  const paperMap = useMemo(() => createNaturalPaperMap(maps.map), [maps.map]);
  useEffect(() => () => paperMap.dispose(), [paperMap]);
  const textures = useMemo(() => createParcelTextures(palette), [palette]);
  const normalScale = useMemo(() => new Vector2(.18, .18), []);
  const renderedFrames = useRef(0);
  // Wait for completed textured frames rather than revealing at mount time.
  useFrame(() => {
    renderedFrames.current += 1;
    if (renderedFrames.current === 2) onReady();
  });
  useEffect(() => () => Object.values(textures).forEach((texture) => texture.dispose()), [textures]);
  return <group rotation={[0, -.1, 0]}>
    <RoundedBox args={[3.05, 1.94, 2.04]} radius={.022} smoothness={5} position={[0, -.035, 0]} castShadow receiveShadow>
      <meshStandardMaterial {...maps} map={paperMap} normalScale={normalScale} roughness={.94} metalness={0} />
    </RoundedBox>
    {[-1, 1].map((side) => <RoundedBox key={side} args={[1.519, .032, 2.033]} radius={.009} smoothness={4} position={[side * .764, .953, 0]}>
      <meshStandardMaterial {...maps} map={paperMap} normalScale={normalScale} roughness={.95} />
    </RoundedBox>)}
    <mesh position={[0, .974, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[.25, 2.03]} /><meshPhysicalMaterial color={palette.band} roughness={.63} clearcoat={.08} bumpMap={textures.bump} bumpScale={.012} />
    </mesh>
    {[-1, 1].map((side) => <mesh key={side} position={[0, .69, side * 1.025]} rotation={[0, side === -1 ? Math.PI : 0, 0]}>
      <planeGeometry args={[.25, .54]} /><meshPhysicalMaterial color={palette.band} roughness={.63} clearcoat={.08} />
    </mesh>)}
    <mesh position={[-.76, .98, -.12]} rotation={[-Math.PI / 2, 0, -.018]}>
      <planeGeometry args={[.96, .66]} /><meshStandardMaterial map={textures.shippingLabel} roughness={.98} />
    </mesh>
    <mesh position={[-.06, -.18, 1.028]}>
      <planeGeometry args={[2.4, 1]} />
      <meshStandardMaterial map={textures.brand} transparent depthWrite={false} roughness={1} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
    <mesh position={[1.527, -.46, .05]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[1.38, .69]} />
      <meshStandardMaterial map={textures.handlingMarks} transparent depthWrite={false} roughness={1} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  </group>;
}