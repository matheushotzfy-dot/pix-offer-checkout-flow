import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { bindCapiRecovery, capiTrack, getFbCookies, initMetaPixel, nextPageViewId } from "@/lib/pixel";
import { captureUtms } from "@/lib/utmStore";

/**
 * PageView em toda troca de rota, enviado simultaneamente pelo Pixel do
 * navegador e pela CAPI com o mesmo `event_id` (o Meta deduplica e conta uma
 * vez só). A primeira visualização de cada rota reaproveita o id que o script
 * inline do index.html já disparou; revisitas na mesma sessão ganham id novo,
 * então navegar de volta continua sendo contabilizado.
 */
const MetaPixelTracker = () => {
  const { pathname, search } = useLocation();

  useEffect(() => {
    // Aquece cookies (_fbp / captura fbclid) e carrega o fbq o quanto antes.
    getFbCookies();
    void initMetaPixel();
    // Reenvia eventos que ficaram presos numa conexão ruim / aba fechada.
    bindCapiRecovery();
  }, []);

  useEffect(() => {
    captureUtms();
    const href = typeof window !== "undefined" ? window.location.href : pathname + search;
    void capiTrack("PageView", undefined, { eventId: nextPageViewId(href) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);

  return null;
};

export default MetaPixelTracker;
