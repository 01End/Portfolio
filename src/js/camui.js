// ------------------------------------------------------------------
// What the camera does across the whole page: a "camera on" pill with
// a stop button (always visible while it runs), raising your hand to ask
// a question (a ring fills while you hold it), and small reactions to a
// few gestures the pretrained classifier recognises reliably.
// ------------------------------------------------------------------
import { cam } from './camera.js';

const REACT = {
  Thumb_Up: { icon: '👍', text: 'Thanks! Say hi any time:', email: true },
  Thumb_Down: { icon: '👎', text: 'Fair. Tell me what to fix:', email: true },
  Victory: { icon: '✌️', text: 'Peace. Now try raising your hand.' },
  ILoveYou: { icon: '🤟', text: 'Right back at you.' },
};

export function initCamUI({ email, scrollToId }) {
  // ---- the pill ----
  const pill = document.createElement('div');
  pill.className = 'cam-pill'; pill.hidden = true;
  pill.innerHTML = '<i></i><span></span><button type="button">Stop</button>';
  document.body.append(pill);
  pill.querySelector('button').addEventListener('click', () => cam.stop());

  // ---- the raised-hand ring ----
  const ring = document.createElement('div');
  ring.className = 'cam-raise'; ring.hidden = true;
  ring.innerHTML = '<i></i><span>Yes? Keep it up</span>';
  document.body.append(ring);

  // ---- toasts + emoji bursts ----
  const toast = document.createElement('div');
  toast.className = 'cam-toast'; toast.setAttribute('role', 'status');
  document.body.append(toast);
  let toastT = 0;
  function say(html, ms = 3800) {
    toast.innerHTML = html; toast.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), ms);
  }
  function burst(icon) {
    for (let i = 0; i < 9; i++) {
      const s = document.createElement('span');
      s.className = 'cam-burst'; s.textContent = icon;
      s.style.setProperty('--dx', `${(Math.random() - 0.5) * 260}px`);
      s.style.setProperty('--dy', `${-120 - Math.random() * 220}px`);
      s.style.setProperty('--r', `${(Math.random() - 0.5) * 60}deg`);
      s.style.animationDelay = `${i * 40}ms`;
      document.body.append(s);
      setTimeout(() => s.remove(), 1800);
    }
  }

  cam.on((type, data) => {
    if (type === 'state') {
      pill.hidden = cam.state === 'off';
      pill.classList.toggle('err', cam.state === 'error');
      pill.querySelector('span').textContent = cam.state === 'on' ? 'Camera on. Nothing leaves this browser.' : cam.state === 'loading' ? cam.message || 'Starting' : cam.message;
      pill.querySelector('button').textContent = cam.state === 'error' ? 'Close' : 'Stop';
      if (cam.state !== 'on') ring.hidden = true;
      if (cam.state === 'on' && !cam.quiet && scrollY < innerHeight) say('<b>Move your head</b> to look around. <b>Raise your hand</b> to ask me something.', 5200);
      if (cam.state === 'error') pill.querySelector('button').onclick = () => { pill.hidden = true; };
      else pill.querySelector('button').onclick = null;
    }
    pill.classList.toggle('small', cam.quiet && cam.state === 'on'); // out of the way of someone writing
    if (cam.quiet && type !== 'state') { ring.hidden = true; return; } // the lab is using the hands
    if (type === 'raise') {
      ring.hidden = data <= 0;
      ring.style.setProperty('--p', data);
    }
    if (type === 'raised') {
      ring.hidden = true;
      burst('🙋');
      say('You raised your hand. <b>Ask me anything.</b>');
      scrollToId('ask');
      setTimeout(() => document.getElementById('ask-q')?.focus({ preventScroll: true }), 900);
    }
    if (type === 'gesture' && REACT[data]) {
      const r = REACT[data];
      burst(r.icon);
      say(`${r.icon} ${r.text}${r.email ? ` <a href="mailto:${email}">${email}</a>` : ''}`);
    }
  });
}
