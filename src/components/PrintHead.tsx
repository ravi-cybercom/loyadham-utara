export default function PrintHead({ title, note }: { title: string; note?: string }) {
  return (
    <div className="print-only mb-4 text-center">
      <div lang="gu" style={{ fontSize: '16pt', fontWeight: 700 }}>લોયાધામ મહોત્સવ ઉતારા</div>
      <div style={{ fontSize: '13pt', fontWeight: 600 }}>{title}</div>
      <div>{[note, `Printed ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', dateStyle: 'short', timeStyle: 'short' })}`].filter(Boolean).join(' · ')}</div>
    </div>
  );
}
