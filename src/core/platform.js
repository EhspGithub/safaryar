import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { App as CapApp } from '@capacitor/app';

export const isNative = () => Capacitor.isNativePlatform();

const nativeFs = {
  async read(name) {
    const r = await Filesystem.readFile({ path: name, directory: Directory.Data, encoding: Encoding.UTF8 });
    return r.data;
  },
  async write(name, text) {
    await Filesystem.writeFile({ path: name, directory: Directory.Data, data: text, encoding: Encoding.UTF8 });
  },
  async replace(from, to) {
    await Filesystem.deleteFile({ path: to, directory: Directory.Data }).catch(() => {});
    await Filesystem.rename({ from, to, directory: Directory.Data, toDirectory: Directory.Data });
  },
};
const webFs = {
  async read(name) { return localStorage.getItem(name); },
  async write(name, text) { localStorage.setItem(name, text); },
  async replace(from, to) { localStorage.setItem(to, localStorage.getItem(from)); localStorage.removeItem(from); },
};
export const fileSystem = () => (isNative() ? nativeFs : webFs);

function toBase64(bytes) {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  return btoa(bin);
}
const asBytes = (data) => (typeof data === 'string' ? new TextEncoder().encode(data) : data);

function browserDownload(name, bytes, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const pad = (n) => String(n).padStart(2, '0');
/** نام یکتا: اندروید اجازهٔ بازنویسی فایلی را که نصب قبلی برنامه ساخته نمی‌دهد. */
function uniqueName(name, now = new Date()) {
  const i = name.lastIndexOf('.');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${name.slice(0, i)}-${stamp}${name.slice(i)}`;
}

/** فایل را در Documents/Safaryar ذخیره می‌کند؛ اگر گوشی اجازه ندهد، منوی اشتراک باز می‌شود تا فایل از دست نرود. */
export async function saveFile(name, data, mime, title = name) {
  const bytes = asBytes(data);
  const file = uniqueName(name);
  if (!isNative()) { browserDownload(file, bytes, mime); return `${file} دانلود شد`; }
  await Filesystem.requestPermissions().catch(() => {});
  try {
    await Filesystem.writeFile({ path: `Safaryar/${file}`, directory: Directory.Documents, data: toBase64(bytes), recursive: true });
    return `در پوشهٔ Documents/Safaryar ذخیره شد: ${file}`;
  } catch (first) {
    console.error('saveFile', first);
    await shareFile(file, bytes, mime, title);
    return 'گوشی اجازهٔ ذخیره در پوشه را نداد؛ فایل از راه منوی اشتراک فرستاده شد';
  }
}

export async function shareFile(name, data, mime, title) {
  const bytes = asBytes(data);
  if (isNative()) {
    const { uri } = await Filesystem.writeFile({ path: name, directory: Directory.Cache, data: toBase64(bytes) });
    await Share.share({ title, files: [uri], dialogTitle: title });
    return null;
  }
  const file = new File([bytes], name, { type: mime });
  if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title }); return null; }
  browserDownload(name, bytes, mime);
  return 'این مرورگر اشتراک‌گذاری ندارد؛ فایل دانلود شد';
}

export function onBack(handler) {
  if (isNative()) {
    CapApp.addListener('backButton', handler);
  } else {
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') handler(); });
  }
}
export const exitApp = () => { if (isNative()) CapApp.exitApp(); };
