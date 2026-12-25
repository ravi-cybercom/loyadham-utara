import type { ReactNode } from 'react';
import LangSwitch from './LangSwitch';
import { Mark, Temple, Toran } from './art';

export default function SignInFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <header className="relative flex flex-col overflow-hidden bg-[#272729] text-white">
        <Toran className="flex-none" />
        <div className="flex flex-1 flex-col justify-between gap-6 px-6 pt-6 lg:px-14 lg:pt-16">
          <div>
            <p lang="gu" className="text-[30px] leading-tight font-semibold lg:text-[52px]">લોયાધામ મહોત્સવ</p>
            <p className="mt-2 text-[17px] text-[#cccccc] lg:text-[21px]">Utara: rooms and guests, all in one place</p>
          </div>
          <Temple className="mx-auto w-full max-w-[560px] text-[#f29a5c] max-lg:max-h-36" />
        </div>
      </header>
      <main className="flex justify-center px-5 py-10 lg:items-center">
        <div className="w-full max-w-sm">
          <div className="flex items-center justify-between gap-3"><Mark size={44} /><LangSwitch /></div>
          <h1 className="mt-5 mb-6 text-[28px]">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
