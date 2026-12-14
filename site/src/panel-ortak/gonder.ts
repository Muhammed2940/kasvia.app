// Giriş bilgilerini kişiye gönderme: WhatsApp (wa.me), SMS (sms:) ve e-posta (mailto:) bağlantıları.
// Mesaj sunucumuzdan geçmez; personelin cihazındaki WhatsApp / mesaj / e-posta uygulaması açılır, gönderen personeldir.
import { dugme, el } from './ui';

/** Türkiye biçimli numarayı uluslararası rakamlara çevirir: "0532 000 00 00" → "905320000000". */
export function telefonUluslararasi(tel: string) {
  const s = tel.trim().replace(/[^\d+]/g, '');
  if (s.startsWith('+')) return s.slice(1).replace(/\D/g, '');
  if (s.startsWith('00')) return s.slice(2);
  if (s.length === 11 && s.startsWith('0')) return `9${s}`;
  if (s.length === 10 && s.startsWith('5')) return `90${s}`;
  return s;
}

export const whatsappAdresi = (tel: string, mesaj: string) => {
  const n = telefonUluslararasi(tel);
  return `https://wa.me/${n.length >= 8 ? n : ''}?text=${encodeURIComponent(mesaj)}`;
};
export const smsAdresi = (tel: string, mesaj: string) => {
  const n = telefonUluslararasi(tel);
  return `sms:${n.length >= 8 ? `+${n}` : ''}?body=${encodeURIComponent(mesaj)}`;
};
export const epostaAdresi = (eposta: string, konu: string, mesaj: string) =>
  `mailto:${encodeURIComponent(eposta.trim())}?subject=${encodeURIComponent(konu)}&body=${encodeURIComponent(mesaj)}`;

/** Telefon / e-posta alanları ve WhatsApp · SMS · E-posta düğmeleri (giriş bilgisi penceresine eklenir). */
export function gonderKutusu(o: { telefon: string; eposta?: string; konu: string; mesaj: string }) {
  const tel = el('input', { type: 'tel', maxlength: '30', value: o.telefon, placeholder: '0532 000 00 00', autocomplete: 'off', 'aria-label': 'Telefon' });
  const eposta = el('input', { type: 'email', maxlength: '120', value: o.eposta ?? '', placeholder: 'ornek@eposta.com', autocomplete: 'off', 'aria-label': 'E-posta' });
  const telVar = () => {
    const ok = telefonUluslararasi(tel.value).length >= 8;
    tel.setCustomValidity(ok ? '' : 'Geçerli bir telefon numarası girin.');
    if (!ok) tel.reportValidity();
    return ok;
  };
  return el('fieldset', { class: 'yn-gonder' },
    el('legend', {}, 'Kişiye gönder'),
    el('div', { class: 'yn-gonder-alanlar' }, tel, eposta),
    el('div', { class: 'yn-gonder-dugmeler' },
      dugme('WhatsApp', () => telVar() && window.open(whatsappAdresi(tel.value, o.mesaj), '_blank', 'noopener'), 'ikincil', 'mesaj'),
      dugme('SMS', () => telVar() && (location.href = smsAdresi(tel.value, o.mesaj)), 'ikincil', 'telefon'),
      dugme('E-posta', () => (location.href = epostaAdresi(eposta.value, o.konu, o.mesaj)), 'ikincil', 'posta')),
    el('p', { class: 'yn-ipucu' }, 'Telefonunuzdaki ya da bilgisayarınızdaki WhatsApp, mesaj veya e-posta uygulaması hazır mesajla açılır; göndermeyi siz onaylarsınız.'));
}
