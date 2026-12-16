import { Suspense, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { DirectionalLight, Group } from "three";
import type { ParcelPalette } from "./parcelMaterials";
import { KraftParcel } from "./KraftParcel";
export interface ParcelSceneProps { palette: ParcelPalette; spinning: boolean; onReady: () => void; }
function Studio({ palette, spinning, onReady }: ParcelSceneProps) {
  const parcel = useRef<Group>(null);
  const revealLight = useRef<DirectionalLight>(null);
  const elapsed = useRef(0);
  useFrame((_, rawDelta) => {
    if (!spinning) return;
    elapsed.current += Math.min(rawDelta, .05);
    if (parcel.current) parcel.current.rotation.y = Math.sin(elapsed.current * .38) * .18;
    const progress = Math.min(1, elapsed.current / 2.2);
    if (revealLight.current) {
      revealLight.current.position.x = -5 + progress * 10;
      revealLight.current.intensity = Math.sin(progress * Math.PI) * 1.1;
    }
  });
  // Direct studio lighting avoids six environment renders and shadow blur passes.
  return <>
    <hemisphereLight args={[palette.paper, palette.cardboard, 1.8]} />
    <directionalLight position={[-3, 7, 5]} intensity={3} color={palette.paper} />
    <directionalLight position={[4, 2, -3]} intensity={1.1} color={palette.paper} />
    <directionalLight ref={revealLight} position={[-5, 3, 5]} intensity={0} color={palette.paper} />
    <group ref={parcel}><Suspense fallback={null}><KraftParcel palette={palette} onReady={onReady} /></Suspense></group>
  </>;
}
export default function ParcelScene(props: ParcelSceneProps) {
  return <Canvas camera={{ position: [3.4, 2.7, 7.2], fov: 33 }} dpr={[1, 1.35]}
    gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}><Studio {...props} /></Canvas>;
}
