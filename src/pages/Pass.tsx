// What a guest opens from the message: a code for the desk to scan. It asks the server nothing.
import { lazy, Suspense, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { t } from '../i18n';
import SignInFrame from '../components/SignInFrame';
import { Notice } from '../components/ui';
import { isPass, scanLink } from '../lib/pass';

const Qr = lazy(() => import('../components/Qr'));
const SIZE = 264;

export default function Pass() {
  const { id = '' } = useParams();
  useEffect(() => { document.title = t('Your guest pass · Loyadham Utara'); }, []);
  return (
    <SignInFrame title="Your guest pass">
      {isPass(id) ? <>
        <p className="-mt-4 mb-5 text-muted">Show this code at the desk when you arrive. One code is enough for everyone in your booking.</p>
        <div className="grid justify-items-center rounded-[18px] border border-line bg-white p-3" style={{ minHeight: SIZE }}>
          <Suspense><Qr text={scanLink(id)} label="Your pass code" size={SIZE} /></Suspense>
        </div>
        <p className="mt-5 text-[14px] text-muted">Take a screenshot now, so you have it without internet too.</p>
      </> : <Notice tone="amber">This link isn’t complete. Please open it again from your message.</Notice>}
    </SignInFrame>
  );
}
