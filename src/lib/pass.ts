// A guest's pass: a QR code that says which booking is theirs, and nothing about them.
// Only someone who is signed in can see what it belongs to.
const here = () => location.href.split('#')[0];

/** What the guest opens on their phone */
export const passLink = (id: string) => `${here()}#/pass/${id}`;
/** What the code itself holds. A phone's own camera opens it too, for someone who is signed in. */
export const scanLink = (id: string) => `${here()}#/scan/${id}`;
export const isPass = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
/** The booking in a scanned code, or nothing when it is some other code */
export const readPass = (text: string) => {
  const id = /#\/(?:scan|pass)\/([0-9a-f-]+)$/i.exec(text.trim())?.[1] ?? '';
  return isPass(id) ? id : undefined;
};
