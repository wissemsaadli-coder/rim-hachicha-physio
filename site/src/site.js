// Small helpers; the page reads and works without them, except for the contact form.
const videos = [...document.querySelectorAll('.video')];
for (const box of videos) {
  const video = box.querySelector('video');
  const button = box.querySelector('.play');
  video.controls = false;
  button.hidden = false;
  button.addEventListener('click', () => {
    video.controls = true;
    button.hidden = true;
    video.focus();
    video.play().catch(() => {});
  });
  video.addEventListener('play', () => {
    for (const other of videos) if (other !== box) other.querySelector('video').pause();
  });
}

const menu = document.querySelector('.menu');
menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.open = false; });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menu.open) return;
  menu.open = false;
  menu.querySelector('summary').focus();
});

const form = document.querySelector('#contact-form');
if (form) {
  form.hidden = false;
  const name = form.elements.namedItem('name');
  const error = document.querySelector('#f-error');
  const showError = (on) => {
    error.hidden = !on;
    name.setAttribute('aria-invalid', String(on));
  };
  name.addEventListener('input', () => showError(false));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const field = (k) => form.elements.namedItem(k).value.trim();
    if (!field('name')) {
      showError(true);
      name.focus();
      return;
    }
    const d = form.dataset;
    // Replacement as a function: "$&" typed by a visitor stays plain text.
    const lines = [d.greeting.replace('{name}', () => field('name'))];
    if (field('clinic')) lines.push(d.clinic.replace('{clinic}', () => field('clinic')));
    lines.push(field('message') || d.default);
    const message = lines.join('\n');
    const link = document.createElement('a');
    if (e.submitter?.value === 'email' || !d.whatsapp) {
      link.href = `mailto:${d.email}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(message.replaceAll('\n', '\r\n'))}`;
    } else {
      link.href = `https://wa.me/${d.whatsapp}?text=${encodeURIComponent(message)}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.click();
  });
}
