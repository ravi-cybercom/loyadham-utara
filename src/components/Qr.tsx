// Loaded only when a QR code is shown.
import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

export default function Qr({ text, label, size = 200 }: { text: string; label: string; size?: number }) {
  const { path, cells } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const cells = qr.getModuleCount();
    let path = '';
    for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
    return { path, cells };
  }, [text]);
  // Always dark on white, or a camera can't read it in the dark look
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`-4 -4 ${cells + 8} ${cells + 8}`} shapeRendering="crispEdges" className="rounded-[12px] bg-white">
      <path d={path} fill="#000" />
    </svg>
  );
}
